#!/usr/bin/env python3
"""
Genere le contenu EN CLAIR du coffre Ansible d'un environnement GCL.

    cd infra/ansible
    ../scripts/gen-secrets.py production > inventories/production/group_vars/all/vault.yml
    ansible-vault encrypt inventories/production/group_vars/all/vault.yml

Le script lit l'inventaire (inventories/<env>/hosts.yml) pour produire une paire
de cles WireGuard par noeud du maillage et un certificat TLS pgBackRest par
noeud de base. Il refuse d'ecrire sur un terminal (pour ne pas laisser de
secret dans l'historique d'affichage) et n'ecrit jamais de fichier lui-meme.

Les valeurs "A_COMPLETER" sont des identifiants fournis par des tiers (OVHcloud,
Postmark, GitHub) : a saisir ensuite avec `ansible-vault edit`.

Dependances : PyYAML et cryptography (deja installes avec ansible-core).
"""
from __future__ import annotations

import argparse
import base64
import datetime as dt
import ipaddress
import secrets
import sys
from pathlib import Path

import yaml
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, rsa, x25519
from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID

ANSIBLE_DIR = Path(__file__).resolve().parent.parent / "ansible"
TODO = "A_COMPLETER"


def token(nbytes: int = 48) -> str:
    return secrets.token_urlsafe(nbytes)


def b64key(nbytes: int = 32) -> str:
    return base64.b64encode(secrets.token_bytes(nbytes)).decode()


def rsa_keypair(bits: int = 3072) -> tuple[str, str]:
    key = rsa.generate_private_key(public_exponent=65537, key_size=bits)
    private = key.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    ).decode()
    public = key.public_key().public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    ).decode()
    return private, public


def wg_keypair() -> dict[str, str]:
    key = x25519.X25519PrivateKey.generate()
    private = key.private_bytes(serialization.Encoding.Raw, serialization.PrivateFormat.Raw, serialization.NoEncryption())
    public = key.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
    return {"private": base64.b64encode(private).decode(), "public": base64.b64encode(public).decode()}


def _pem_key(key) -> str:
    return key.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    ).decode()


def pgbackrest_pki(env: str, nodes: dict[str, str]) -> tuple[str, dict[str, dict[str, str]]]:
    """Autorite interne (10 ans) et un certificat client+serveur par noeud (5 ans)."""
    now = dt.datetime.now(dt.UTC)
    ca_key = ec.generate_private_key(ec.SECP256R1())
    ca_name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, f"GCL pgBackRest CA {env}")])
    ca_cert = (
        x509.CertificateBuilder()
        .subject_name(ca_name)
        .issuer_name(ca_name)
        .public_key(ca_key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - dt.timedelta(minutes=5))
        .not_valid_after(now + dt.timedelta(days=3650))
        .add_extension(x509.BasicConstraints(ca=True, path_length=0), critical=True)
        .add_extension(x509.KeyUsage(False, False, False, False, False, True, True, False, False), critical=True)
        .sign(ca_key, hashes.SHA256())
    )
    certs: dict[str, dict[str, str]] = {}
    for host, ip in nodes.items():
        key = ec.generate_private_key(ec.SECP256R1())
        san = [x509.DNSName(host)]
        if ip:
            san.append(x509.IPAddress(ipaddress.ip_address(ip)))
        cert = (
            x509.CertificateBuilder()
            .subject_name(x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, host)]))
            .issuer_name(ca_name)
            .public_key(key.public_key())
            .serial_number(x509.random_serial_number())
            .not_valid_before(now - dt.timedelta(minutes=5))
            .not_valid_after(now + dt.timedelta(days=1825))
            .add_extension(x509.SubjectAlternativeName(san), critical=False)
            .add_extension(
                x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH, ExtendedKeyUsageOID.CLIENT_AUTH]), critical=False
            )
            .sign(ca_key, hashes.SHA256())
        )
        certs[host] = {"crt": cert.public_bytes(serialization.Encoding.PEM).decode(), "key": _pem_key(key)}
    return ca_cert.public_bytes(serialization.Encoding.PEM).decode(), certs


def group_hosts(inventory: dict, group: str) -> dict[str, dict]:
    """Hotes d'un groupe (et leurs variables declarees n'importe ou dans l'inventaire)."""
    declared: dict[str, dict] = {}

    def walk(node: dict) -> None:
        for name, hvars in (node.get("hosts") or {}).items():
            declared.setdefault(name, {}).update(hvars or {})
        for child in (node.get("children") or {}).values():
            walk(child or {})

    walk(inventory["all"])
    members = ((inventory["all"].get("children") or {}).get(group) or {}).get("hosts") or {}
    return {name: declared.get(name, {}) for name in members}


class Literal(str):
    """Chaine rendue en bloc litteral YAML (cles PEM multi-lignes)."""


def _literal(dumper, data):
    return dumper.represent_scalar("tag:yaml.org,2002:str", data, style="|")


yaml.SafeDumper.add_representer(Literal, _literal)


def literalize(value):
    if isinstance(value, dict):
        return {k: literalize(v) for k, v in value.items()}
    if isinstance(value, str) and "\n" in value:
        return Literal(value)
    return value


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("env", choices=["dev", "recette", "preprod", "production"])
    args = parser.parse_args()

    if sys.stdout.isatty():
        print("Refus : rediriger la sortie vers vault.yml puis le chiffrer (ansible-vault encrypt).", file=sys.stderr)
        return 2

    inventory = yaml.safe_load((ANSIBLE_DIR / "inventories" / args.env / "hosts.yml").read_text(encoding="utf-8"))
    jwt_private, jwt_public = rsa_keypair()

    vault: dict = {
        "vault_django_secret_key": token(50),
        "vault_file_encryption_key": b64key(32),
        "vault_audit_log_signing_key": b64key(32),
        "vault_altcha_hmac_key": token(32),
        "vault_ussd_msisdn_hash_key": token(32),
        "vault_ussd_callback_secret": token(32),
        "vault_jwt_private_key": jwt_private,
        "vault_jwt_public_key": jwt_public,
        "vault_postgres_app_password": token(24),
        "vault_smtp_password": TODO,
        "vault_registry_username": TODO,
        "vault_registry_password": TODO,
    }

    if args.env in ("dev", "recette"):
        # SeaweedFS local : identifiants libres (remplacer si bucket OVHcloud).
        vault["vault_storage_access_key_id"] = token(12)
        vault["vault_storage_secret_access_key"] = token(32)
    else:
        mesh = group_hosts(inventory, "wireguard_mesh")
        db_nodes = group_hosts(inventory, "db_nodes")
        bastions = group_hosts(inventory, "bastion")
        wg = {}
        for host in mesh:
            wg[host] = wg_keypair()
            if host in bastions:
                admin = wg_keypair()
                wg[host]["admin_private"] = admin["private"]
                wg[host]["admin_public"] = admin["public"]
        ca_crt, tls = pgbackrest_pki(args.env, {h: v.get("wg_ip", "") for h, v in db_nodes.items()})
        vault.update(
            {
                "vault_postgres_replication_password": token(24),
                "vault_postgres_monitoring_password": token(24),
                "vault_redis_password": token(32),
                "vault_storage_access_key_id": TODO,
                "vault_storage_secret_access_key": TODO,
                "vault_backup_s3_access_key_id": TODO,
                "vault_backup_s3_secret_access_key": TODO,
                "vault_pgbackrest_cipher_pass": token(48),
                "vault_pgbackrest_tls_ca_crt": ca_crt,
                "vault_pgbackrest_tls": tls,
                "vault_wireguard_keys": wg,
                "vault_grafana_admin_password": token(24),
                "vault_ovh_application_key": TODO,
                "vault_ovh_application_secret": TODO,
                "vault_ovh_consumer_key": TODO,
                "vault_tls_fullchain": "",
                "vault_tls_privkey": "",
            }
        )

    sys.stdout.write(f"---\n# Coffre GCL {args.env} genere le {dt.date.today().isoformat()} - A CHIFFRER IMMEDIATEMENT.\n")
    yaml.safe_dump(literalize(vault), sys.stdout, sort_keys=False, allow_unicode=True, width=1000)
    return 0


if __name__ == "__main__":
    sys.exit(main())
