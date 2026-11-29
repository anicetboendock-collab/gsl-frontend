#!/usr/bin/env python3
"""
Rotation de la paire de cles JWT RS256 d'un environnement, dans son coffre
Ansible chiffre (inventories/<env>/group_vars/all/vault.yml).

    cd infra/ansible
    ANSIBLE_VAULT_PASSWORD_FILE=~/.gcl-vault-production ../scripts/rotate-jwt-keys.py production
    ansible-playbook -i inventories/production/hosts.yml playbooks/rotate-jwt.yml \
        -e confirm=ROTATION-JWT-production

Le coffre est dechiffre en memoire, jamais ecrit en clair sur le disque : la
nouvelle version est rechiffree par `ansible-vault encrypt` lue sur l'entree
standard, d'ou l'obligation d'un fichier de mot de passe
(ANSIBLE_VAULT_PASSWORD_FILE). L'ancienne cle publique est conservee dans
`vault_jwt_previous_public_key` (tracabilite) ; l'ancien coffre chiffre est
garde a cote (vault.yml.<date>.bak) jusqu'a validation.
"""
from __future__ import annotations

import datetime as dt
import os
import shutil
import subprocess
import sys
from pathlib import Path

import yaml
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

ANSIBLE_DIR = Path(__file__).resolve().parent.parent / "ansible"


class Literal(str):
    pass


yaml.SafeDumper.add_representer(Literal, lambda d, v: d.represent_scalar("tag:yaml.org,2002:str", v, style="|"))


def literalize(value):
    if isinstance(value, dict):
        return {k: literalize(v) for k, v in value.items()}
    if isinstance(value, str) and "\n" in value:
        return Literal(value)
    return value


def main() -> int:
    if len(sys.argv) != 2 or sys.argv[1] not in ("dev", "recette", "preprod", "production"):
        print(__doc__, file=sys.stderr)
        return 2
    env = sys.argv[1]
    if not os.environ.get("ANSIBLE_VAULT_PASSWORD_FILE"):
        print("ANSIBLE_VAULT_PASSWORD_FILE doit designer le fichier du mot de passe du coffre.", file=sys.stderr)
        return 2

    vault_path = ANSIBLE_DIR / "inventories" / env / "group_vars" / "all" / "vault.yml"
    if not vault_path.read_text(encoding="utf-8").startswith("$ANSIBLE_VAULT;"):
        print(f"{vault_path} n'est pas chiffre : refus.", file=sys.stderr)
        return 1

    plain = subprocess.run(["ansible-vault", "view", str(vault_path)], check=True, capture_output=True, text=True).stdout
    data = yaml.safe_load(plain)

    key = rsa.generate_private_key(public_exponent=65537, key_size=3072)
    private_pem = key.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    ).decode()
    public_pem = key.public_key().public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    ).decode()

    data["vault_jwt_previous_public_key"] = data.get("vault_jwt_public_key", "")
    data["vault_jwt_private_key"] = private_pem
    data["vault_jwt_public_key"] = public_pem
    data["vault_jwt_rotated_at"] = dt.datetime.now(dt.UTC).isoformat(timespec="seconds")

    new_plain = "---\n" + yaml.safe_dump(literalize(data), sort_keys=False, allow_unicode=True, width=1000)
    backup = vault_path.with_name(f"vault.yml.{dt.datetime.now(dt.UTC):%Y%m%dT%H%M%SZ}.bak")
    shutil.copy2(vault_path, backup)
    tmp = vault_path.with_name("vault.yml.tmp")
    subprocess.run(
        ["ansible-vault", "encrypt", "--output", str(tmp)], input=new_plain, check=True, text=True, capture_output=True
    )
    if not tmp.read_text(encoding="utf-8").startswith("$ANSIBLE_VAULT;"):
        tmp.unlink()
        print("Echec du rechiffrement : coffre inchange.", file=sys.stderr)
        return 1
    tmp.replace(vault_path)
    print(f"Nouvelle paire JWT ecrite dans {vault_path} (ancien coffre : {backup.name}).")
    print(f"Deployer : ansible-playbook -i inventories/{env}/hosts.yml playbooks/rotate-jwt.yml -e confirm=ROTATION-JWT-{env}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
