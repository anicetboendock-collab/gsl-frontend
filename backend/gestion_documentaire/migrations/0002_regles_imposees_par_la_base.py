from django.db import migrations

# Règles du chapitre 6 imposées par la base elle-même (comme le journal d'audit, core 0003) :
# - une fiche n'est jamais supprimée et sa référence ne change jamais : une référence, même abrogée, reste réservée ;
# - une version n'est jamais supprimée ; son numéro, sa fiche, son PDF, sa source et son empreinte ne changent jamais
#   (un fichier publié n'est jamais écrasé) ;
# - un accusé de lecture n'est ni modifié ni supprimé.
# La suppression physique, après l'échéance de conservation, passera par une procédure de destruction journalisée qui
# désactivera explicitement ces déclencheurs (administrateur de base), jamais par l'application.
SQL = """
CREATE OR REPLACE FUNCTION gd_fiches_regles() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'gd_fiches : une fiche n''est jamais supprimée (référence réservée)';
    END IF;
    IF NEW.reference <> OLD.reference THEN
        RAISE EXCEPTION 'gd_fiches : la référence n''est pas modifiable';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER gd_fiches_regles_trg
    BEFORE UPDATE OR DELETE ON gd_fiches
    FOR EACH ROW EXECUTE FUNCTION gd_fiches_regles();

CREATE OR REPLACE FUNCTION gd_versions_regles() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'gd_versions : une version n''est jamais supprimée';
    END IF;
    IF NEW.numero <> OLD.numero OR NEW.fiche_id <> OLD.fiche_id OR NEW.pdf_id <> OLD.pdf_id
       OR NEW.empreinte <> OLD.empreinte OR NEW.source_id IS DISTINCT FROM OLD.source_id THEN
        RAISE EXCEPTION 'gd_versions : un fichier déposé n''est jamais remplacé (nouvelle version obligatoire)';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER gd_versions_regles_trg
    BEFORE UPDATE OR DELETE ON gd_versions
    FOR EACH ROW EXECUTE FUNCTION gd_versions_regles();

CREATE OR REPLACE FUNCTION gd_accuses_ajout_seul() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'gd_accuses_lecture est en ajout seul (% interdit)', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER gd_accuses_ajout_seul_trg
    BEFORE UPDATE OR DELETE ON gd_accuses_lecture
    FOR EACH ROW EXECUTE FUNCTION gd_accuses_ajout_seul();
"""

REVERSE = """
DROP TRIGGER IF EXISTS gd_accuses_ajout_seul_trg ON gd_accuses_lecture;
DROP FUNCTION IF EXISTS gd_accuses_ajout_seul();
DROP TRIGGER IF EXISTS gd_versions_regles_trg ON gd_versions;
DROP FUNCTION IF EXISTS gd_versions_regles();
DROP TRIGGER IF EXISTS gd_fiches_regles_trg ON gd_fiches;
DROP FUNCTION IF EXISTS gd_fiches_regles();
"""


class Migration(migrations.Migration):
    dependencies = [("gestion_documentaire", "0001_initial")]
    operations = [migrations.RunSQL(SQL, REVERSE)]
