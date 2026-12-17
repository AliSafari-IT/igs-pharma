-- igs-pharma#298: the welcome mail, the first system template of the e-mail centre. Sent by the
-- worker when a customer account is created; the owner edits or switches it off in the back-office.
-- The starter copy is WELCOME_TEXTS in packages/config/src/email.ts. Idempotent.
INSERT INTO messaging.templates (id, system_key, category, name, enabled, updated_by_type, updated_by_id)
VALUES (gen_random_uuid(), 'welcome', 'system', 'Welcome mail', true, 'system', 'migration')
ON CONFLICT (system_key) DO NOTHING;
--> statement-breakpoint
INSERT INTO messaging.template_texts (template_id, locale, subject, preheader, heading, body, button_text, button_url)
SELECT t.id, v.locale, v.subject, v.preheader, v.heading, v.body, v.button_text, v.button_url
FROM messaging.templates t, (VALUES
  ('nl', 'Welkom bij IGS-Pharma, {{name}}', 'Uw account is klaar. Zo haalt u het meeste uit onze online apotheek.', 'Welkom bij IGS-Pharma', 'Dag {{name}},

Fijn dat u er bent! Uw account bij onze online apotheek is klaar. Hier vindt u alles om meteen goed te starten.

**Wat u bij ons kunt doen:**
- Zoek en bestel uw vrij verkrijgbare geneesmiddelen en verzorgingsproducten, in vier talen
- Haal uw bestelling af in de apotheek of laat ze thuis leveren
- Volg uw bestellingen en bewaar uw adressen onder **Mijn account**
- Beheer zelf uw privacy- en e-mailvoorkeuren, wanneer u maar wilt

**Een vraag over een geneesmiddel?** Onze apothekers helpen u graag, in de apotheek of telefonisch. Lees altijd de bijsluiter en vraag advies bij twijfel.

Tot binnenkort!', 'Ontdek de webwinkel', '/nl'),
  ('fr', 'Bienvenue chez IGS-Pharma, {{name}}', 'Votre compte est prêt. Voici comment profiter au mieux de notre pharmacie en ligne.', 'Bienvenue chez IGS-Pharma', 'Bonjour {{name}},

Nous sommes ravis de vous accueillir ! Votre compte sur notre pharmacie en ligne est prêt. Voici l''essentiel pour bien commencer.

**Ce que vous pouvez faire chez nous :**
- Rechercher et commander vos médicaments sans ordonnance et produits de soin, en quatre langues
- Retirer votre commande à la pharmacie ou la faire livrer à domicile
- Suivre vos commandes et enregistrer vos adresses dans **Mon compte**
- Gérer vous-même vos préférences de confidentialité et d''e-mail, à tout moment

**Une question sur un médicament ?** Nos pharmaciens vous conseillent volontiers, à la pharmacie ou par téléphone. Lisez toujours la notice et demandez conseil en cas de doute.

À bientôt !', 'Découvrir la boutique', '/fr'),
  ('de', 'Willkommen bei IGS-Pharma, {{name}}', 'Ihr Konto ist bereit. So nutzen Sie unsere Online-Apotheke optimal.', 'Willkommen bei IGS-Pharma', 'Guten Tag {{name}},

Schön, dass Sie da sind! Ihr Konto in unserer Online-Apotheke ist bereit. Hier finden Sie alles für einen guten Start.

**Das können Sie bei uns tun:**
- Rezeptfreie Arzneimittel und Pflegeprodukte suchen und bestellen, in vier Sprachen
- Ihre Bestellung in der Apotheke abholen oder nach Hause liefern lassen
- Ihre Bestellungen verfolgen und Adressen unter **Mein Konto** speichern
- Ihre Datenschutz- und E-Mail-Einstellungen jederzeit selbst verwalten

**Eine Frage zu einem Arzneimittel?** Unsere Apotheker beraten Sie gern, in der Apotheke oder telefonisch. Lesen Sie immer die Packungsbeilage und fragen Sie im Zweifel nach.

Bis bald!', 'Zum Webshop', '/de'),
  ('en', 'Welcome to IGS-Pharma, {{name}}', 'Your account is ready. Here is how to get the most out of our online pharmacy.', 'Welcome to IGS-Pharma', 'Hello {{name}},

We are glad you are here! Your account with our online pharmacy is ready. Here is everything you need to get off to a good start.

**What you can do with us:**
- Find and order your over-the-counter medicines and care products, in four languages
- Collect your order at the pharmacy or have it delivered to your door
- Follow your orders and save your addresses under **My account**
- Manage your privacy and e-mail preferences yourself, whenever you like

**A question about a medicine?** Our pharmacists are happy to help, at the pharmacy or by phone. Always read the leaflet and ask for advice when in doubt.

See you soon!', 'Visit the webshop', '/en')
) AS v(locale, subject, preheader, heading, body, button_text, button_url)
WHERE t.system_key = 'welcome'
ON CONFLICT (template_id, locale) DO NOTHING;
