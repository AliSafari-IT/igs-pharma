import type { HelpCopy } from "../model";

export const fr: HelpCopy = {
  ui: {
    title: "Centre d'aide",
    metaDescription:
      "Toutes les réponses pour faire vos achats chez IGS-Pharma : recherche, panier, commande, paiement, retrait, livraison, compte et vie privée.",
    heroKicker: "Centre d'aide",
    heroTitle: "Comment pouvons-nous vous aider ?",
    heroIntro:
      "Des guides pas à pas pour tout ce que vous pouvez faire dans notre pharmacie en ligne, de la recherche d'un produit au retrait de votre commande.",
    searchLabel: "Rechercher dans le Centre d'aide",
    searchPlaceholder: "Par exemple : payer, retrait, mot de passe, livraison…",
    searchSubmit: "Rechercher",
    searchShortcut: "Appuyez sur / pour rechercher",
    searchResults: "{count} articles pour « {q} »",
    searchResultsOne: "1 article pour « {q} »",
    searchNone: "Aucun résultat pour « {q} ».",
    searchNoneHint: "Essayez un autre mot, ou parcourez les thèmes ci-dessous.",
    searchSuggestions: "Recherches fréquentes",
    searchClear: "Effacer la recherche",
    searchKeyboardHint: "↓ pour aller aux résultats, Entrée pour ouvrir, Échap pour revenir",
    popularHeading: "Questions fréquentes",
    topicsHeading: "Parcourir par thème",
    allArticlesHeading: "Tous les articles d'aide",
    articleCount: "{count} articles",
    articleCountOne: "1 article",
    browseTopic: "Voir les articles",
    contents: "Articles d'aide",
    onThisPage: "Sur cette page",
    related: "Articles liés",
    previous: "Précédent",
    next: "Suivant",
    backToHelp: "Centre d'aide",
    documentsNav: "Tous les articles d'aide",
    stillNeedHelp: "Encore une question ?",
    stillNeedHelpText:
      "Nos pharmaciens vous aident volontiers pendant les heures d'ouverture, par téléphone ou par e-mail.",
    callUs: "Appeler la pharmacie",
    mailUs: "Envoyer un e-mail",
    emergency: "En dehors des heures d'ouverture",
    emergencyText: "Pharmacie de garde : 0903 99 000. En cas d'urgence, appelez le 112.",
    tip: "Bon à savoir",
    warn: "Important",
    faq: "Questions fréquentes",
    readingTime: "{count} min de lecture",
    footerLink: "Centre d'aide",
    headerLink: "Aide",
    suggestions: ["retrait", "payer", "livraison", "mot de passe", "CNK", "vie privée"],
  },
  categories: {
    start: { title: "Premiers pas", blurb: "Le fonctionnement, les langues, l'application." },
    find: { title: "Trouver un produit", blurb: "Recherche, catégories et fiches produit." },
    cart: { title: "Votre panier", blurb: "Ajouter, modifier et retirer des produits." },
    order: { title: "Commander et payer", blurb: "Commande, paiement, le contrôle du pharmacien." },
    delivery: { title: "Retrait et livraison", blurb: "À la pharmacie ou chez vous." },
    follow: { title: "Suivi de commande", blurb: "Statut, suivi du colis et historique." },
    account: { title: "Votre compte", blurb: "Inscription, connexion, données et sécurité." },
    safety: {
      title: "Vie privée et sécurité",
      blurb: "Vos données, médicaments sûrs, nous contacter.",
    },
  },
  articles: {
    "how-it-works": {
      title: "Comment fonctionne IGS-Pharma",
      summary:
        "Commandez en ligne, un pharmacien vérifie votre commande, puis retirez-la ou faites-la livrer.",
      keywords: [
        "commencer",
        "début",
        "aperçu",
        "pharmacie en ligne",
        "comment commander",
        "étapes",
      ],
      blocks: [
        {
          type: "p",
          text: "IGS-Pharma est la boutique en ligne d'une vraie pharmacie belge. Vous choisissez en ligne des produits sans ordonnance, et l'équipe de la pharmacie prépare votre commande avec le même soin qu'au comptoir.",
        },
        { type: "h", text: "Votre commande en quatre étapes" },
        {
          type: "steps",
          items: [
            "**Trouvez vos produits** : recherchez par nom, marque ou code CNK, ou parcourez les catégories.",
            "**Remplissez votre panier et commandez** : donnez vos coordonnées et choisissez comment recevoir votre commande.",
            "**Un pharmacien vérifie votre commande** si elle contient un médicament, avant sa préparation.",
            "**Retirez-la ou recevez-la** : nous vous écrivons dès que votre commande est prête à la pharmacie ou en route.",
          ],
        },
        {
          type: "tip",
          text: "Un compte n'est pas nécessaire pour commander. Avec un compte, vos coordonnées sont remplies pour vous et toutes vos commandes sont au même endroit.",
          when: "accounts",
        },
        {
          type: "p",
          text: "La commande en ligne n'est pas encore ouverte : voir [La boutique est un aperçu](/help/shop-preview).",
          when: "!cart",
        },
        {
          type: "faq",
          items: [
            {
              q: "Puis-je commander des médicaments sur ordonnance ?",
              a: "Pas encore. La boutique vend uniquement des produits sans ordonnance. Pour une ordonnance, rendez-vous à la pharmacie.",
            },
            {
              q: "Qui est derrière la boutique ?",
              a: "Une pharmacie belge avec un pharmacien titulaire. Toutes ses coordonnées figurent en bas de chaque page, sous « À propos de cette pharmacie ».",
            },
          ],
        },
      ],
    },
    "shop-preview": {
      title: "La boutique est un aperçu",
      summary:
        "Vous pouvez déjà visiter la boutique et passer une commande test avant son ouverture en 2027 ; les vraies commandes arrivent au lancement.",
      keywords: ["aperçu", "ouverture", "lancement", "2027", "bientôt", "pas ouvert", "test"],
      blocks: [
        {
          type: "p",
          text: "Jusqu'à l'ouverture officielle de la boutique en 2027, une bannière jaune en haut de la page indique qu'il s'agit d'un **aperçu**. Tout ce que vous voyez est réel, mais la boutique n'est pas encore opérationnelle.",
        },
        { type: "h", text: "Ce que vous pouvez faire dans l'aperçu" },
        {
          type: "list",
          items: [
            "Parcourir toutes les catégories et rechercher des produits.",
            "Consulter les informations, les prix et le stock.",
            "Remplir votre panier, passer une commande test et payer avec un paiement test : vous choisissez ce que répond la banque.",
          ],
          when: "cart",
        },
        {
          type: "list",
          items: [
            "Parcourir toutes les catégories et rechercher des produits.",
            "Consulter les informations, les prix et le stock.",
          ],
          when: "!cart",
        },
        {
          type: "warn",
          text: "Dans l'aperçu, aucun argent n'est débité et aucune commande n'est préparée ni livrée.",
        },
        {
          type: "tip",
          text: "Besoin d'un produit aujourd'hui ? La pharmacie est ouverte comme d'habitude : son adresse et ses heures d'ouverture figurent en bas de chaque page.",
        },
      ],
    },
    "language-and-theme": {
      title: "Changer de langue ou passer en mode sombre",
      summary:
        "La boutique parle français, néerlandais, allemand et anglais, en thème clair ou sombre.",
      keywords: [
        "langue",
        "nederlands",
        "deutsch",
        "english",
        "sombre",
        "clair",
        "thème",
        "mode nuit",
        "couleurs",
      ],
      blocks: [
        { type: "h", text: "Changer de langue" },
        {
          type: "steps",
          items: [
            "Cliquez sur les deux lettres (NL, FR, DE ou EN) en haut à droite de la page.",
            "Choisissez votre langue. Vous restez sur la même page, dans cette langue.",
          ],
        },
        {
          type: "p",
          text: "Les textes des produits viennent du fabricant. Si un texte n'existe pas encore dans votre langue, la page l'indique et l'affiche dans une autre langue.",
        },
        { type: "h", text: "Clair ou sombre" },
        {
          type: "p",
          text: "Cliquez sur le bouton soleil ou lune à côté de la langue pour changer. La boutique retient votre choix sur cet appareil. Sans choix, elle suit le réglage de votre appareil.",
        },
        {
          type: "tip",
          text: "La langue de nos e-mails se règle séparément dans votre compte, sous [Vos données](/help/details-and-addresses).",
          when: "accounts",
        },
      ],
    },
    "mobile-app": {
      title: "La boutique sur votre téléphone",
      summary:
        "Le site fonctionne sur tout téléphone, et l'application IGS-Pharma pour Android garde votre liste.",
      keywords: [
        "application",
        "app",
        "android",
        "mobile",
        "smartphone",
        "tablette",
        "télécharger",
        "gsm",
      ],
      blocks: [
        {
          type: "p",
          text: "Le site s'adapte à votre écran. Sur un téléphone, un menu en bas vous donne **Boutique** et **Rechercher** en un geste.",
        },
        {
          type: "p",
          text: "Votre **Panier** s'y trouve aussi.",
          when: "cart",
        },
        {
          type: "p",
          text: "Ainsi que votre **Compte**.",
          when: "accounts",
        },
        { type: "h", text: "L'application IGS-Pharma pour Android" },
        {
          type: "list",
          items: [
            "Parcourir et rechercher toute la gamme, et lire les informations produit.",
            "Tenir **Ma liste** : les produits que vous achetez souvent, gardés sur votre téléphone.",
            "Trouver l'adresse, les heures d'ouverture et le numéro de la pharmacie.",
          ],
        },
        {
          type: "p",
          text: "Vous commandez sur le site : dans l'application, **Commander ma liste** ouvre votre liste dans la boutique. Voir [Commander votre liste depuis l'application](/help/list-from-app).",
          when: "cart",
        },
      ],
    },
    "search-products": {
      title: "Rechercher un produit",
      summary: "Recherchez par nom, marque ou code CNK, puis triez et filtrez les résultats.",
      keywords: [
        "trouver",
        "chercher",
        "recherche",
        "cnk",
        "code-barres",
        "marque",
        "nom",
        "introuvable",
        "résultats",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Tapez dans le champ de recherche en haut de chaque page : un nom de produit, une marque ou un code CNK.",
            "Appuyez sur Entrée ou sur la loupe. Tapez au moins 2 caractères.",
            "Triez les résultats par pertinence, nom ou prix, ou cochez **En stock uniquement**.",
          ],
        },
        {
          type: "tip",
          text: "Le **CNK** est le code belge à 7 chiffres d'un produit de pharmacie. Il figure sur la boîte et sur votre ticket, et trouve toujours le produit exact.",
        },
        { type: "h", text: "Aucun résultat ?" },
        {
          type: "list",
          items: [
            "Vérifiez l'orthographe, ou essayez un mot plus court (« ibupro » au lieu du nom complet).",
            "Cherchez plutôt la marque ou la substance active.",
            "Parcourez les catégories : voir [Parcourir les catégories](/help/browse-categories).",
            "Toujours rien ? La pharmacie peut souvent le commander : [contactez-nous](/help/contact).",
          ],
        },
      ],
    },
    "browse-categories": {
      title: "Parcourir les catégories, trier et filtrer",
      summary: "Explorez la gamme par catégorie et affinez avec le tri et le filtre de stock.",
      keywords: [
        "catégorie",
        "catégories",
        "menu",
        "trier",
        "filtre",
        "prix",
        "en stock",
        "moins cher",
      ],
      blocks: [
        {
          type: "p",
          text: "Le menu sous l'en-tête présente les catégories principales. Ouvrez-en une pour voir ses produits et, s'il y en a, ses sous-catégories.",
        },
        { type: "h", text: "Trier et filtrer" },
        {
          type: "list",
          items: [
            "**Trier par** : par défaut, nouveautés, nom (A–Z), prix croissant ou décroissant.",
            "**En stock uniquement** : masque les produits actuellement hors stock.",
            "Appuyez sur **Appliquer** pour mettre la liste à jour ; **Effacer les filtres** la réinitialise.",
          ],
        },
        {
          type: "p",
          text: "Les longues listes sont réparties sur plusieurs pages : utilisez les numéros en bas. Le chemin en haut (le fil d'Ariane) vous ramène à une catégorie plus large.",
        },
      ],
    },
    "product-page": {
      title: "Comprendre une fiche produit",
      summary:
        "Prix, stock, CNK, description et avertissements : ce que signifie chaque élément d'une fiche.",
      keywords: [
        "produit",
        "prix",
        "tva",
        "stock",
        "notice",
        "avertissements",
        "description",
        "presque épuisé",
        "médicament",
      ],
      blocks: [
        {
          type: "list",
          items: [
            "**Prix** : toujours TVA comprise. « Prix à venir » signifie que la pharmacie ne l'a pas encore fixé.",
            "**Stock** : « En stock », « Plus que quelques-uns » ou « Hors stock ».",
            "**CNK** : le code pharmacie belge du produit.",
            "**Description et avertissements** : fournis par le fabricant. Lisez les avertissements avant usage.",
          ],
        },
        {
          type: "warn",
          text: "Pour un médicament, la fiche vous rappelle de lire attentivement la notice. En cas de doute, demandez à votre pharmacien : voir [Utiliser les médicaments en toute sécurité](/help/medicine-safety).",
        },
        {
          type: "p",
          text: "Appuyez sur **Ajouter au panier** pour le commander. Voir [Ajouter des produits au panier](/help/add-to-cart).",
          when: "cart",
        },
      ],
    },
    "add-to-cart": {
      title: "Ajouter des produits au panier",
      summary:
        "Mettez des produits dans votre panier depuis une fiche produit et vérifiez le total.",
      keywords: ["panier", "ajouter", "acheter", "caddie", "commander"],
      blocks: [
        {
          type: "steps",
          items: [
            "Ouvrez un produit et appuyez sur **Ajouter au panier**.",
            "Un message le confirme, et le nombre sur le bouton **Panier** augmente.",
            "Ouvrez votre panier avec le bouton Panier en haut (ou en bas sur un téléphone).",
          ],
        },
        {
          type: "p",
          text: "Votre panier affiche chaque produit, son prix TVA comprise et le total. Le total est indicatif : les prix sont recalculés au moment de commander.",
        },
        {
          type: "tip",
          text: "Votre panier indique combien il manque pour la livraison gratuite, quand la pharmacie la propose.",
          when: "homeDelivery",
        },
        {
          type: "faq",
          items: [
            {
              q: "« Vous ne pouvez pas commander davantage de ce produit » ?",
              a: "Certains produits ont un maximum par commande, pour votre sécurité. Votre pharmacien peut vous en dire plus.",
            },
            {
              q: "« Votre panier est plein » ?",
              a: "Un panier contient un nombre limité de produits différents. Retirez-en un pour en ajouter un autre.",
            },
          ],
        },
      ],
    },
    "change-cart": {
      title: "Modifier les quantités ou retirer des produits",
      summary: "Changez une quantité, retirez un produit, et corrigez les lignes en rupture.",
      keywords: [
        "quantité",
        "modifier",
        "retirer",
        "supprimer",
        "stock",
        "insuffisant",
        "mettre à jour",
        "vider le panier",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Dans votre panier, changez le nombre dans **Quantité** et appuyez sur **Modifier**.",
            "Pour enlever un produit, appuyez sur **Retirer**.",
          ],
        },
        { type: "h", text: "Un produit est signalé en rouge" },
        {
          type: "p",
          text: "Le stock change au cours de la journée. Quand il n'y a pas assez d'un produit, la ligne l'indique :",
        },
        {
          type: "list",
          items: [
            "**Stock insuffisant pour cette quantité** : choisissez-en moins.",
            "**En rupture de stock pour le moment** : retirez-le pour commander le reste.",
          ],
        },
        {
          type: "warn",
          text: "Vous pouvez commander dès que chaque produit signalé est diminué ou retiré.",
        },
      ],
    },
    "list-from-app": {
      title: "Commander votre liste depuis l'application",
      summary:
        "Envoyez Ma liste de l'application Android vers votre panier sur le site, en un geste.",
      keywords: [
        "application",
        "ma liste",
        "liste",
        "lien",
        "expiré",
        "envoyer",
        "commander ma liste",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Dans l'application IGS-Pharma, ouvrez **Ma liste** et touchez **Commander ma liste**.",
            "Le site s'ouvre et affiche votre liste avec les prix et le stock du jour.",
            "Appuyez sur **Ajouter à mon panier**. Rien n'est ajouté avant.",
            "Vérifiez les quantités dans votre panier et commandez.",
          ],
        },
        {
          type: "p",
          text: "Une liste compte jusqu'à 30 produits. Les produits qui ne peuvent pas être commandés pour l'instant sont affichés mais pas ajoutés.",
        },
        {
          type: "warn",
          text: "Le lien est valable 15 minutes. « Ce lien a expiré » ? Touchez à nouveau **Commander ma liste** dans l'application.",
        },
      ],
    },
    "place-order": {
      title: "Passer une commande pas à pas",
      summary: "De votre panier à votre numéro de commande : ce qui se passe quand vous commandez.",
      keywords: [
        "commander",
        "commande",
        "acheter",
        "passer la commande",
        "confirmer",
        "coordonnées",
        "invité",
        "sans compte",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Dans votre panier, appuyez sur **Commander**. Nous réservons alors les produits pour vous.",
            "**Votre commande** : vérifiez les produits et le total.",
            "**Retrait ou livraison** : choisissez comment recevoir votre commande.",
            "**Vos coordonnées** : nom, adresse e-mail et numéro de téléphone.",
            "Appuyez sur **Commande avec obligation de paiement**. Vous payez à l'étape suivante.",
          ],
          when: "homeDelivery",
        },
        {
          type: "steps",
          items: [
            "Dans votre panier, appuyez sur **Commander**. Nous réservons alors les produits pour vous.",
            "**Votre commande** : vérifiez les produits et le total.",
            "**Retrait** : vous retirez gratuitement votre commande à la pharmacie.",
            "**Vos coordonnées** : nom, adresse e-mail et numéro de téléphone.",
            "Appuyez sur **Commande avec obligation de paiement**. Vous payez à l'étape suivante.",
          ],
          when: "!homeDelivery",
        },
        {
          type: "p",
          text: "Nous envoyons la confirmation à votre adresse e-mail, puis un message quand votre commande est prête.",
        },
        {
          type: "tip",
          text: "Connecté ? Vos coordonnées et votre adresse principale sont remplies pour vous. Vous pouvez encore les modifier.",
          when: "accounts",
        },
        {
          type: "faq",
          items: [
            {
              q: "« Le prix de livraison a changé pendant votre commande » ?",
              a: "La pharmacie a entre-temps modifié ses prix de livraison. Vérifiez le nouveau montant et confirmez à nouveau.",
            },
          ],
          when: "homeDelivery",
        },
        {
          type: "faq",
          items: [
            {
              q: "« Cette commande a été remplacée par une plus récente » ?",
              a: "Vous avez recommencé, par exemple dans un autre onglet. Seule la plus récente compte : retournez à votre panier.",
            },
          ],
        },
      ],
    },
    reservation: {
      title: "Nous réservons vos produits 15 minutes",
      summary:
        "Pendant la commande, vos produits sont mis de côté ; si le temps est écoulé, recommencez simplement.",
      keywords: [
        "réservation",
        "expiré",
        "temps",
        "minuteur",
        "réservé",
        "15 minutes",
        "mis de côté",
        "recommencer",
      ],
      blocks: [
        {
          type: "p",
          text: "Quand vous commencez à commander, nous mettons vos produits de côté pour que personne d'autre ne les achète. La page indique jusqu'à quand : « Nous vous réservons ces produits jusqu'à … ».",
        },
        {
          type: "p",
          text: "Cela fait **15 minutes** : largement le temps de remplir vos coordonnées et de payer.",
        },
        { type: "h", text: "Votre réservation a expiré" },
        {
          type: "steps",
          items: [
            "Appuyez sur **Recommencer**. Votre panier est toujours là.",
            "Nous revérifions le stock et réservons les produits pour 15 nouvelles minutes.",
          ],
        },
        {
          type: "tip",
          text: "Les prix et le stock sont revérifiés : une ligne peut maintenant être signalée en rupture. Voir [Modifier votre panier](/help/change-cart).",
        },
      ],
    },
    payment: {
      title: "Payer votre commande",
      summary: "Payez en toute sécurité avec Bancontact, Visa, Mastercard ou Apple Pay via Mollie.",
      keywords: [
        "payer",
        "paiement",
        "bancontact",
        "visa",
        "mastercard",
        "apple pay",
        "carte",
        "mollie",
        "échoué",
        "remboursement",
        "argent",
      ],
      blocks: [
        {
          type: "p",
          text: "Après avoir passé votre commande, appuyez sur **Payer maintenant**. Vous payez sur la page sécurisée de **Mollie**, notre prestataire de paiement. IGS-Pharma ne voit jamais les données de votre carte.",
        },
        {
          type: "list",
          items: ["Bancontact (carte ou application)", "Visa et Mastercard", "Apple Pay"],
        },
        { type: "h", text: "Après le paiement" },
        {
          type: "statuses",
          items: [
            {
              label: "Votre paiement est en cours de traitement",
              text: "Votre banque confirme encore. La page se met à jour d'elle-même.",
              tone: "progress",
            },
            {
              label: "Le paiement n'a pas abouti",
              text: "Rien n'a été payé et la commande a été annulée. Votre panier est toujours prêt : réessayez.",
              tone: "stop",
            },
            {
              label: "Payé, nous vérifions le stock",
              text: "Rarement, un produit s'est épuisé au même moment. Nous vous contactons.",
              tone: "info",
            },
          ],
        },
        {
          type: "warn",
          text: "Pendant l'aperçu, **Payer maintenant** ouvre un **paiement test** au lieu de Mollie : vous choisissez ce que répond la banque (payé, échoué, annulé, expiré, encore en attente, …) et voyez comment votre commande suit. Rien n'est débité.",
        },
      ],
    },
    "pharmacist-check": {
      title: "Pourquoi un pharmacien vérifie votre commande",
      summary:
        "Toute commande contenant un médicament est vérifiée par un pharmacien avant sa préparation.",
      keywords: [
        "pharmacien",
        "vérification",
        "contrôle",
        "médicament",
        "sécurité",
        "conseil",
        "pourquoi",
        "délai",
      ],
      blocks: [
        {
          type: "p",
          text: "Même sans ordonnance, un médicament n'est pas un produit ordinaire. C'est pourquoi un pharmacien examine chaque commande qui en contient un, comme au comptoir.",
        },
        {
          type: "list",
          items: [
            "Les quantités sont-elles raisonnables ?",
            "Les produits vont-ils bien ensemble ?",
            "Un conseil supplémentaire vous serait-il utile ?",
          ],
        },
        {
          type: "p",
          text: "Pendant ce temps, votre commande porte le statut **Chez le pharmacien**.",
        },
        {
          type: "tip",
          text: "Si le pharmacien a une question, nous vous appelons au numéro donné lors de la commande.",
        },
      ],
    },
    pickup: {
      title: "Retirer votre commande à la pharmacie",
      summary:
        "Retrait gratuit à la pharmacie, dès que nous vous prévenons que votre commande est prête.",
      keywords: [
        "retrait",
        "retirer",
        "click and collect",
        "gratuit",
        "magasin",
        "heures d'ouverture",
        "prête",
        "comptoir",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Lors de la commande, choisissez **Retrait à la pharmacie** si un choix vous est proposé. C'est toujours gratuit.",
            "Attendez notre e-mail : « Prête à être retirée ».",
            "Venez à la pharmacie pendant les heures d'ouverture et donnez votre numéro de commande.",
          ],
        },
        {
          type: "p",
          text: "L'adresse et les heures d'ouverture de la pharmacie sont affichées lors de la commande et en bas de chaque page.",
        },
        {
          type: "tip",
          text: "Gardez l'e-mail avec votre numéro de commande à portée de main : le retrait est plus rapide.",
        },
      ],
    },
    "home-delivery": {
      title: "Livraison à domicile en Belgique",
      summary: "Faites livrer votre commande partout en Belgique, et suivez votre colis.",
      keywords: [
        "livraison",
        "envoi",
        "domicile",
        "colis",
        "sendcloud",
        "frais de port",
        "livraison gratuite",
        "adresse",
        "belgique",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Lors de la commande, choisissez **Livraison à domicile en Belgique**.",
            "Indiquez votre rue et numéro, code postal (4 chiffres) et localité.",
            "Le prix de livraison s'ajoute au total à payer.",
          ],
        },
        {
          type: "p",
          text: "Quand la pharmacie offre la livraison à partir d'un certain montant, votre panier et la commande indiquent combien il manque.",
        },
        { type: "h", text: "Suivre votre colis" },
        {
          type: "p",
          text: "Dès que votre colis part, la page de votre commande affiche un **numéro de suivi** et un lien pour le suivre chez le transporteur.",
        },
        { type: "warn", text: "Nous livrons uniquement en Belgique." },
      ],
    },
    "track-order": {
      title: "Suivre votre commande",
      summary: "La page de votre commande montre le statut à chaque étape, même sans compte.",
      keywords: ["statut", "suivre", "où est ma commande", "suivi", "numéro de commande", "lien"],
      blocks: [
        {
          type: "p",
          text: "Après la commande, vous recevez une page avec votre **numéro de commande** et le statut. Le lien se trouve dans votre e-mail de confirmation.",
        },
        {
          type: "warn",
          text: "Gardez ce lien pour vous : quiconque l'a peut voir votre commande sans se connecter.",
        },
        { type: "h", text: "Ce que signifient les statuts" },
        {
          type: "statuses",
          items: [
            {
              label: "En attente de paiement",
              text: "Votre commande est enregistrée, pas encore payée.",
              tone: "info",
            },
            {
              label: "Chez le pharmacien",
              text: "Un pharmacien vérifie votre commande.",
              tone: "progress",
            },
            { label: "En préparation", text: "L'équipe rassemble vos produits.", tone: "progress" },
            {
              label: "Prête à être retirée",
              text: "Venez la chercher à la pharmacie.",
              tone: "done",
            },
            {
              label: "En route",
              text: "Votre colis est parti ; suivez-le avec le lien de suivi.",
              tone: "progress",
            },
            { label: "Retirée ou livrée", text: "C'est terminé. Merci !", tone: "done" },
            {
              label: "Annulée ou expirée",
              text: "La commande n'a pas été payée à temps ou a été annulée.",
              tone: "stop",
            },
          ],
        },
      ],
    },
    "order-history": {
      title: "Voir toutes vos commandes",
      summary: "Avec un compte, retrouvez chaque commande passée, la plus récente en premier.",
      keywords: [
        "commandes",
        "historique",
        "anciennes commandes",
        "facture",
        "passé",
        "mes commandes",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Connectez-vous et ouvrez **Mon compte**.",
            "Choisissez **Commandes** : numéro, date, statut et total de chaque commande.",
            "Cliquez sur un numéro de commande pour voir le détail.",
          ],
        },
        {
          type: "tip",
          text: "Vos commandes sont des données personnelles : nous pouvons vous demander de vous reconnecter avant de les afficher.",
        },
      ],
    },
    "create-account": {
      title: "Créer un compte",
      summary: "Un compte remplit la commande pour vous et rassemble toutes vos commandes.",
      keywords: [
        "compte",
        "inscription",
        "s'inscrire",
        "créer",
        "nouveau compte",
        "confirmer e-mail",
        "vérifier",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Cliquez sur **Se connecter** en haut, puis sur **Créez-en un**.",
            "Indiquez votre nom, votre adresse e-mail et un mot de passe (quelques mots à la suite, faciles à retenir), puis acceptez les conditions.",
            "Ouvrez l'e-mail que nous vous envoyons et cliquez sur le lien pour confirmer votre adresse.",
            "Connectez-vous : votre compte est prêt.",
          ],
          when: "password",
        },
        {
          type: "steps",
          items: [
            "Cliquez sur **Se connecter** en haut, puis créez un compte.",
            "Acceptez les conditions et indiquez votre adresse e-mail. Nous vous envoyons un code à 6 chiffres.",
            "Tapez le code pour confirmer votre adresse.",
            "Ajoutez si vous le souhaitez une **clé d'accès** (passkey) : vous vous connecterez ensuite avec votre empreinte, votre visage ou le verrouillage de l'écran.",
          ],
          when: "code",
        },
        {
          type: "tip",
          text: "Pas d'e-mail ? Vérifiez vos courriers indésirables. L'e-mail peut prendre quelques minutes.",
        },
        {
          type: "warn",
          text: "Les comptes du personnel de la pharmacie ne fonctionnent pas dans la boutique : utilisez une autre adresse e-mail.",
        },
      ],
    },
    "sign-in": {
      title: "Se connecter, et quand ça ne marche pas",
      summary:
        "Connectez-vous à votre compte, et retrouvez l'accès si vous avez oublié votre mot de passe.",
      keywords: [
        "se connecter",
        "connexion",
        "login",
        "mot de passe",
        "oublié",
        "réinitialiser",
        "code",
        "passkey",
        "bloqué",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Cliquez sur **Se connecter** en haut de la page.",
            "Indiquez votre adresse e-mail et votre mot de passe.",
          ],
          when: "password",
        },
        {
          type: "steps",
          items: [
            "Cliquez sur **Se connecter** en haut de la page.",
            "Utilisez votre **clé d'accès**, ou indiquez votre adresse e-mail et tapez le code à 6 chiffres que nous vous envoyons.",
          ],
          when: "code",
        },
        { type: "h", text: "Mot de passe oublié ?", when: "password" },
        {
          type: "steps",
          items: [
            "Sur la page de connexion, cliquez sur **Mot de passe oublié ?**",
            "Indiquez votre adresse e-mail et appuyez sur **Envoyer le lien**.",
            "Ouvrez l'e-mail dans l'heure et choisissez un nouveau mot de passe. Vous êtes alors déconnecté partout, pour votre sécurité.",
          ],
          when: "password",
        },
        {
          type: "faq",
          items: [
            {
              q: "« Confirmez d'abord votre adresse e-mail » ?",
              a: "Votre adresse n'est pas encore confirmée. Nous venons de vous envoyer un nouveau lien.",
            },
            {
              q: "« Trop de tentatives » ?",
              a: "Pour votre sécurité, patientez un moment puis réessayez.",
            },
          ],
        },
      ],
    },
    "details-and-addresses": {
      title: "Vos données et vos adresses",
      summary:
        "Enregistrez votre numéro et vos adresses pour que la commande se remplisse toute seule.",
      keywords: [
        "profil",
        "données",
        "nom",
        "téléphone",
        "adresse",
        "adresses",
        "principale",
        "date de naissance",
        "langue des e-mails",
      ],
      blocks: [
        {
          type: "p",
          text: "Dans **Mon compte › Profil**, vous indiquez votre nom, votre numéro de téléphone, la langue de nos e-mails et, si vous le souhaitez, votre date de naissance.",
        },
        {
          type: "tip",
          text: "La langue des e-mails ne change pas la langue du site : utilisez pour cela le menu des langues.",
        },
        { type: "h", text: "Vos adresses" },
        {
          type: "steps",
          items: [
            "Ouvrez **Mon compte › Adresses** et remplissez **Ajouter une adresse**.",
            "Donnez-lui un nom si vous voulez, par exemple Maison ou Travail.",
            "Cochez **En faire mon adresse principale** : elle sera remplie lors de la commande.",
          ],
        },
        {
          type: "list",
          items: [
            "Jusqu'à 10 adresses, en Belgique uniquement (code postal à 4 chiffres).",
            "**Modifier**, **Définir comme principale** ou **Supprimer** à côté de chaque adresse.",
          ],
        },
        {
          type: "p",
          text: "Une bannière « Complétez vos données » vous rappelle ce qui manque. Appuyez sur **Plus tard** pour la masquer.",
        },
      ],
    },
    "account-security": {
      title: "Protéger votre compte",
      summary:
        "Changez votre mot de passe ou vos clés d'accès, et déconnectez les appareils inutilisés.",
      keywords: [
        "sécurité",
        "sûr",
        "mot de passe",
        "changer mot de passe",
        "passkey",
        "appareils",
        "déconnexion",
        "piraté",
      ],
      blocks: [
        {
          type: "p",
          text: "Ouvrez **Mon compte › Sécurité**. Pour votre sécurité, nous pouvons d'abord vous demander de vous reconnecter.",
        },
        {
          type: "list",
          items: [
            "**Changer votre mot de passe** : indiquez le mot de passe actuel, puis le nouveau.",
            "**Se déconnecter des autres appareils** : partout sauf ici.",
          ],
          when: "password",
        },
        {
          type: "list",
          items: [
            "**Clés d'accès** : ajoutez, renommez ou supprimez les clés de vos appareils.",
            "**Se déconnecter partout** : sur tous vos appareils, celui-ci compris.",
          ],
          when: "code",
        },
        {
          type: "tip",
          text: "Utilisez un mot de passe que vous n'utilisez nulle part ailleurs. Quelques mots à la suite suffisent et se retiennent facilement.",
          when: "password",
        },
        {
          type: "warn",
          text: "La pharmacie ne vous demande jamais votre mot de passe ni un code par téléphone ou par e-mail.",
        },
      ],
    },
    privacy: {
      title: "Votre vie privée et vos données",
      summary:
        "Choisissez ce que nous pouvons faire de vos données, et demandez-en une copie ou l'effacement.",
      keywords: [
        "vie privée",
        "confidentialité",
        "rgpd",
        "données",
        "cookies",
        "marketing",
        "consentement",
        "effacer",
        "supprimer compte",
        "copie",
      ],
      blocks: [
        {
          type: "p",
          text: "Les données de santé méritent une attention particulière. Nous utilisons vos données uniquement pour traiter vos commandes et respecter les obligations légales d'une pharmacie.",
        },
        { type: "h", text: "Vos choix", when: "accounts" },
        {
          type: "p",
          text: "Dans **Mon compte › Confidentialité**, vous donnez ou retirez à tout moment votre consentement pour les e-mails marketing et les cookies analytiques.",
          when: "accounts",
        },
        { type: "h", text: "Une copie de vos données, ou leur effacement" },
        {
          type: "steps",
          items: [
            "Dans **Mon compte › Confidentialité**, appuyez sur **Demander une copie de mes données** ou **Demander l'effacement de mes données**.",
            "La pharmacie traite chaque demande à la main et répond dans un délai d'un mois.",
            "Suivez le statut de votre demande sur la même page.",
          ],
          when: "accounts",
        },
        {
          type: "p",
          text: "Écrivez à l'adresse e-mail de la pharmacie (en bas de chaque page) pour obtenir une copie ou l'effacement de vos données. Nous répondons dans un délai d'un mois.",
          when: "!accounts",
        },
        {
          type: "warn",
          text: "Certaines données, par exemple sur les médicaments, doivent être conservées par la loi. Nous vous indiquons ce qui est effacé et ce qui est conservé.",
        },
        {
          type: "p",
          text: "Tout est expliqué dans notre [déclaration de confidentialité](/legal/privacy) et notre [politique en matière de cookies](/legal/cookies).",
        },
      ],
    },
    "medicine-safety": {
      title: "Utiliser les médicaments en toute sécurité",
      summary:
        "Lisez la notice, demandez conseil à votre pharmacien, et sachez qui appeler quand nous sommes fermés.",
      keywords: [
        "médicament",
        "sécurité",
        "notice",
        "effets secondaires",
        "urgence",
        "garde",
        "nuit",
        "112",
        "poison",
      ],
      blocks: [
        {
          type: "list",
          items: [
            "Lisez toujours la notice et les avertissements de la fiche produit.",
            "Ne dépassez pas la dose indiquée, et vérifiez les interactions avec les médicaments que vous prenez déjà.",
            "Enceinte, allaitement, pour un enfant ou une maladie chronique ? Demandez d'abord conseil à votre pharmacien.",
          ],
        },
        { type: "h", text: "Quand la pharmacie est fermée" },
        {
          type: "statuses",
          items: [
            {
              label: "Pharmacie de garde : 0903 99 000",
              text: "Trouvez la pharmacie ouverte la plus proche.",
              tone: "info",
            },
            {
              label: "Urgence : 112",
              text: "Pour une urgence médicale, jour et nuit.",
              tone: "stop",
            },
            {
              label: "Centre Antipoisons : 070 245 245",
              text: "Si quelqu'un a avalé un produit par erreur.",
              tone: "progress",
            },
          ],
        },
      ],
    },
    "trusted-pharmacy": {
      title: "Reconnaître une pharmacie en ligne légale",
      summary:
        "Comment vérifier qu'une pharmacie en ligne, y compris la nôtre, est enregistrée en Belgique.",
      keywords: [
        "légal",
        "fiable",
        "faux",
        "afmps",
        "famhp",
        "logo européen",
        "enregistrée",
        "site sûr",
      ],
      blocks: [
        {
          type: "p",
          text: "De faux médicaments sont vendus en ligne. En Belgique, seules les pharmacies enregistrées auprès de l'**AFMPS** (l'agence fédérale des médicaments) peuvent vendre des médicaments en ligne.",
        },
        {
          type: "steps",
          items: [
            "Cherchez les coordonnées de la pharmacie : nom, adresse, pharmacien titulaire et numéro d'autorisation. Les nôtres sont en bas de chaque page.",
            "Cherchez le **logo commun européen** des pharmacies en ligne.",
            "Cliquez sur le logo : il doit mener à la fiche de la pharmacie sur la liste de l'AFMPS.",
          ],
        },
        {
          type: "warn",
          text: "Pas de coordonnées, des prix bien trop bas, ou des médicaments sur ordonnance sans ordonnance ? Ne commandez pas.",
        },
      ],
    },
    contact: {
      title: "Contacter la pharmacie",
      summary: "Appelez ou écrivez à nos pharmaciens pendant les heures d'ouverture.",
      keywords: [
        "contact",
        "téléphone",
        "appeler",
        "e-mail",
        "question",
        "aide",
        "plainte",
        "heures d'ouverture",
        "adresse",
      ],
      blocks: [
        {
          type: "p",
          text: "Le téléphone, l'adresse e-mail, l'adresse et les heures d'ouverture de la pharmacie figurent en bas de chaque page, sous **À propos de cette pharmacie**.",
        },
        {
          type: "tip",
          text: "Mentionnez votre numéro de commande si votre question porte sur une commande : nous la retrouvons tout de suite.",
        },
        {
          type: "p",
          text: "En dehors des heures d'ouverture, voir [Utiliser les médicaments en toute sécurité](/help/medicine-safety) pour la pharmacie de garde et les numéros d'urgence.",
        },
      ],
    },
  },
};
