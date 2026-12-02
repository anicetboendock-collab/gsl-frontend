from django.db import migrations

# Messages en ajout seul, imposes par la base elle-meme : aucune modification ni suppression, meme par
# l'application ou un administrateur qui passerait par l'ORM. L'historique d'une conversation fait foi (differend,
# signalement au RUP) ; une erreur se corrige par un nouveau message. TRUNCATE (base de test) n'est pas concerne.
SQL = """
CREATE OR REPLACE FUNCTION chat_messages_append_only() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'chat_messages est en ajout seul (% interdit)', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER chat_messages_append_only
    BEFORE UPDATE OR DELETE ON chat_messages
    FOR EACH ROW EXECUTE FUNCTION chat_messages_append_only();
"""

REVERSE = """
DROP TRIGGER IF EXISTS chat_messages_append_only ON chat_messages;
DROP FUNCTION IF EXISTS chat_messages_append_only();
"""


class Migration(migrations.Migration):
    dependencies = [("messagerie", "0001_initial")]
    operations = [migrations.RunSQL(SQL, REVERSE)]
