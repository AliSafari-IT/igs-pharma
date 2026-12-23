import type { HelpCopy } from "../model";

export const nl: HelpCopy = {
  ui: {
    title: "Helpcentrum",
    metaDescription:
      "Antwoorden op al je vragen over winkelen bij IGS-Pharma: zoeken, je winkelmandje, bestellen, betalen, afhalen, levering, je account en je privacy.",
    heroKicker: "Helpcentrum",
    heroTitle: "Hoe kunnen we je vandaag helpen?",
    heroIntro:
      "Stap-voor-stapgidsen voor alles wat je in onze online apotheek kunt doen, van een product vinden tot je bestelling afhalen.",
    searchLabel: "Zoek in het Helpcentrum",
    searchPlaceholder: "Bijvoorbeeld: betalen, afhalen, wachtwoord, levering…",
    searchSubmit: "Zoeken",
    searchShortcut: "Druk op / om te zoeken",
    searchResults: "{count} artikels voor “{q}”",
    searchResultsOne: "1 artikel voor “{q}”",
    searchNone: "Niets gevonden voor “{q}”.",
    searchNoneHint: "Probeer een ander woord, of blader door de onderwerpen hieronder.",
    searchSuggestions: "Veel gezocht",
    searchClear: "Zoekopdracht wissen",
    searchKeyboardHint: "↓ naar de resultaten, Enter om te openen, Esc om terug te gaan",
    popularHeading: "Veelgestelde vragen",
    topicsHeading: "Blader per onderwerp",
    allArticlesHeading: "Alle helpartikels",
    articleCount: "{count} artikels",
    articleCountOne: "1 artikel",
    browseTopic: "Bekijk de artikels",
    contents: "Helpartikels",
    onThisPage: "Op deze pagina",
    related: "Gerelateerde artikels",
    previous: "Vorige",
    next: "Volgende",
    backToHelp: "Helpcentrum",
    documentsNav: "Alle helpartikels",
    stillNeedHelp: "Nog een vraag?",
    stillNeedHelpText:
      "Onze apothekers helpen je graag tijdens de openingsuren, telefonisch of per e-mail.",
    callUs: "Bel de apotheek",
    mailUs: "Stuur een e-mail",
    emergency: "Buiten de openingsuren",
    emergencyText: "Apotheek van wacht: 0903 99 000. Bij nood: bel 112.",
    tip: "Goed om te weten",
    warn: "Belangrijk",
    faq: "Veelgestelde vragen",
    readingTime: "{count} min. lezen",
    footerLink: "Helpcentrum",
    headerLink: "Hulp",
    suggestions: ["afhalen", "betalen", "levering", "wachtwoord", "CNK", "privacy"],
  },
  categories: {
    start: { title: "Aan de slag", blurb: "Hoe de winkel werkt, talen, de app." },
    find: { title: "Producten vinden", blurb: "Zoeken, categorieën en productpagina's." },
    cart: { title: "Je winkelmandje", blurb: "Producten toevoegen, wijzigen en verwijderen." },
    order: {
      title: "Bestellen en betalen",
      blurb: "Afrekenen, betalen, de controle door de apotheker.",
    },
    delivery: {
      title: "Afhalen en levering",
      blurb: "Afhalen in de apotheek of thuis laten leveren.",
    },
    follow: { title: "Bestelling opvolgen", blurb: "Status, tracking en je bestellingen." },
    account: { title: "Je account", blurb: "Registreren, aanmelden, gegevens en beveiliging." },
    safety: {
      title: "Privacy en veiligheid",
      blurb: "Je gegevens, veilige geneesmiddelen, contact.",
    },
  },
  articles: {
    "how-it-works": {
      title: "Zo werkt IGS-Pharma",
      summary:
        "Bestel online, een apotheker controleert je bestelling, en je haalt ze af of laat ze leveren.",
      keywords: ["starten", "begin", "overzicht", "online apotheek", "hoe bestellen", "stappen"],
      blocks: [
        {
          type: "p",
          text: "IGS-Pharma is de webshop van een echte Belgische apotheek. Je kiest online producten zonder voorschrift, en het apotheekteam maakt je bestelling klaar met dezelfde zorg als aan de toonbank.",
        },
        { type: "h", text: "Je bestelling in vier stappen" },
        {
          type: "steps",
          items: [
            "**Vind je producten**: zoek op naam, merk of CNK-code, of blader door de categorieën.",
            "**Vul je mandje en reken af**: geef je gegevens en kies hoe je je bestelling wilt ontvangen.",
            "**Een apotheker controleert je bestelling** als er een geneesmiddel in zit, voor ze wordt klaargemaakt.",
            "**Afhalen of ontvangen**: we mailen je zodra je bestelling klaarligt in de apotheek of onderweg is.",
          ],
        },
        {
          type: "tip",
          text: "Je hebt geen account nodig om te bestellen. Met een account vult het afrekenen je gegevens in en zie je al je bestellingen op één plek.",
          when: "accounts",
        },
        {
          type: "p",
          text: "Online bestellen is nog niet open: zie [De winkel is een preview](/help/shop-preview).",
          when: "!cart",
        },
        {
          type: "faq",
          items: [
            {
              q: "Kan ik geneesmiddelen op voorschrift bestellen?",
              a: "Nog niet. De webshop verkoopt alleen producten zonder voorschrift. Voor een voorschrift ga je naar de apotheek.",
            },
            {
              q: "Wie zit er achter de winkel?",
              a: "Een Belgische apotheek met een titularis-apotheker. Alle gegevens staan onderaan elke pagina, onder “Over deze apotheek”.",
            },
          ],
        },
      ],
    },
    "shop-preview": {
      title: "De winkel is een preview",
      summary:
        "Je kunt al rondkijken en een testbestelling plaatsen voor de winkel in 2027 opent; echt bestellen kan vanaf de lancering.",
      keywords: ["preview", "opening", "lancering", "2027", "binnenkort", "niet open", "test"],
      blocks: [
        {
          type: "p",
          text: "Tot de webshop in 2027 officieel opent, staat er bovenaan een gele balk die zegt dat het een **preview** is. Alles wat je ziet is echt, maar de winkel werkt nog niet.",
        },
        { type: "h", text: "Wat je in de preview kunt doen" },
        {
          type: "list",
          items: [
            "Alle categorieën bekijken en producten zoeken.",
            "Productinformatie, prijzen en voorraad lezen.",
            "Je mandje vullen, een testbestelling plaatsen en betalen met een testbetaling: je kiest zelf wat de bank antwoordt.",
          ],
          when: "cart",
        },
        {
          type: "list",
          items: [
            "Alle categorieën bekijken en producten zoeken.",
            "Productinformatie, prijzen en voorraad lezen.",
          ],
          when: "!cart",
        },
        {
          type: "warn",
          text: "In de preview wordt geen geld aangerekend en wordt geen bestelling klaargemaakt of geleverd.",
        },
        {
          type: "tip",
          text: "Vandaag een product nodig? De apotheek zelf is gewoon open: het adres en de openingsuren staan onderaan elke pagina.",
        },
      ],
    },
    "language-and-theme": {
      title: "Taal wijzigen of donkere modus kiezen",
      summary:
        "De winkel spreekt Nederlands, Frans, Duits en Engels, in een licht of donker thema.",
      keywords: [
        "taal",
        "frans",
        "duits",
        "engels",
        "donker",
        "licht",
        "thema",
        "nachtmodus",
        "kleuren",
      ],
      blocks: [
        { type: "h", text: "De taal wijzigen" },
        {
          type: "steps",
          items: [
            "Klik op de twee letters (NL, FR, DE of EN) rechtsboven op de pagina.",
            "Kies je taal. Je blijft op dezelfde pagina, nu in die taal.",
          ],
        },
        {
          type: "p",
          text: "Productteksten komen van de fabrikant. Bestaat een tekst nog niet in jouw taal, dan staat dat erbij en zie je hem in een andere taal.",
        },
        { type: "h", text: "Licht of donker" },
        {
          type: "p",
          text: "Klik op de zon- of maanknop naast de taal om te wisselen. De winkel onthoudt je keuze op dit toestel. Zonder keuze volgt hij de instelling van je toestel.",
        },
        {
          type: "tip",
          text: "De taal van onze e-mails stel je apart in, in je account onder [Je gegevens](/help/details-and-addresses).",
          when: "accounts",
        },
      ],
    },
    "mobile-app": {
      title: "De winkel op je telefoon",
      summary:
        "De website werkt op elke telefoon, en de IGS-Pharma-app voor Android bewaart je lijstje.",
      keywords: [
        "app",
        "android",
        "mobiel",
        "smartphone",
        "tablet",
        "downloaden",
        "gsm",
        "telefoon",
      ],
      blocks: [
        {
          type: "p",
          text: "De website past zich aan je scherm aan. Op een telefoon geeft een menu onderaan je met één tik **Winkel** en **Zoeken**.",
        },
        {
          type: "p",
          text: "Ook je **Mandje** staat daar.",
          when: "cart",
        },
        {
          type: "p",
          text: "En ook je **Account**.",
          when: "accounts",
        },
        { type: "h", text: "De IGS-Pharma-app voor Android" },
        {
          type: "list",
          items: [
            "Het hele aanbod bekijken en doorzoeken, en productinformatie lezen.",
            "**Mijn lijst** bijhouden: producten die je vaak koopt, bewaard op je telefoon.",
            "Het adres, de openingsuren en het telefoonnummer van de apotheek vinden.",
          ],
        },
        {
          type: "p",
          text: "Je bestelt op de website: in de app opent **Bestel mijn lijst** je lijst in de webshop. Zie [Bestel je lijst uit de app](/help/list-from-app).",
          when: "cart",
        },
      ],
    },
    "search-products": {
      title: "Een product zoeken",
      summary: "Zoek op naam, merk of CNK-code, en sorteer en filter daarna de resultaten.",
      keywords: [
        "vinden",
        "zoeken",
        "opzoeken",
        "cnk",
        "barcode",
        "merk",
        "naam",
        "niet gevonden",
        "resultaten",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Typ in het zoekveld bovenaan elke pagina: een productnaam, een merk of een CNK-code.",
            "Druk op Enter of op het vergrootglas. Typ minstens 2 tekens.",
            "Sorteer de resultaten op relevantie, naam of prijs, of vink **Alleen op voorraad** aan.",
          ],
        },
        {
          type: "tip",
          text: "De **CNK** is de Belgische 7-cijferige code van een apotheekproduct. Hij staat op de doos en op je kasticket, en vindt altijd precies het juiste product.",
        },
        { type: "h", text: "Niets gevonden?" },
        {
          type: "list",
          items: [
            "Controleer de spelling, of probeer een korter woord (“ibupro” in plaats van de volledige naam).",
            "Zoek op het merk of op de werkzame stof.",
            "Blader door de categorieën: zie [Categorieën bekijken](/help/browse-categories).",
            "Nog steeds niets? De apotheek kan het vaak bestellen: [neem contact op](/help/contact).",
          ],
        },
      ],
    },
    "browse-categories": {
      title: "Categorieën bekijken, sorteren en filteren",
      summary: "Ontdek het aanbod per categorie en verfijn met sorteren en de voorraadfilter.",
      keywords: [
        "categorie",
        "categorieën",
        "menu",
        "sorteren",
        "filter",
        "prijs",
        "op voorraad",
        "goedkoopste",
      ],
      blocks: [
        {
          type: "p",
          text: "Het menu onder de hoofding toont de hoofdcategorieën. Open er een om de producten te zien en, als die er zijn, de subcategorieën.",
        },
        { type: "h", text: "Sorteren en filteren" },
        {
          type: "list",
          items: [
            "**Sorteren op**: standaard, nieuwste, naam (A–Z), prijs van laag naar hoog of van hoog naar laag.",
            "**Alleen op voorraad**: verbergt producten die nu niet op voorraad zijn.",
            "Druk op **Toepassen** om de lijst bij te werken; **Filters wissen** zet ze terug.",
          ],
        },
        {
          type: "p",
          text: "Lange lijsten zijn verdeeld over pagina's: gebruik de paginanummers onderaan. Het pad bovenaan (de broodkruimel) brengt je terug naar een bredere categorie.",
        },
      ],
    },
    "product-page": {
      title: "Een productpagina begrijpen",
      summary:
        "Prijs, voorraad, CNK, beschrijving en waarschuwingen: wat alles op een productpagina betekent.",
      keywords: [
        "product",
        "prijs",
        "btw",
        "voorraad",
        "bijsluiter",
        "waarschuwingen",
        "beschrijving",
        "bijna op",
        "geneesmiddel",
      ],
      blocks: [
        {
          type: "list",
          items: [
            "**Prijs**: altijd inclusief btw. “Prijs volgt” betekent dat de apotheek hem nog niet heeft vastgelegd.",
            "**Voorraad**: “Op voorraad”, “Nog enkele beschikbaar” of “Niet op voorraad”.",
            "**CNK**: de Belgische apotheekcode van het product.",
            "**Beschrijving en waarschuwingen**: van de fabrikant. Lees de waarschuwingen voor gebruik.",
          ],
        },
        {
          type: "warn",
          text: "Bij een geneesmiddel herinnert de pagina je eraan de bijsluiter aandachtig te lezen. Twijfel je, vraag het je apotheker: zie [Geneesmiddelen veilig gebruiken](/help/medicine-safety).",
        },
        {
          type: "p",
          text: "Druk op **In winkelwagen** om het te bestellen. Zie [Producten in je mandje leggen](/help/add-to-cart).",
          when: "cart",
        },
      ],
    },
    "add-to-cart": {
      title: "Producten in je mandje leggen",
      summary: "Leg producten in je mandje vanaf een productpagina en bekijk het totaal.",
      keywords: ["mandje", "winkelmandje", "toevoegen", "kopen", "winkelwagen", "bestellen"],
      blocks: [
        {
          type: "steps",
          items: [
            "Open een product en druk op **In winkelwagen**.",
            "Een melding bevestigt het, en het getal op de knop **Mandje** stijgt.",
            "Open je mandje met de knop Mandje bovenaan (of onderaan op een telefoon).",
          ],
        },
        {
          type: "p",
          text: "Je mandje toont elk product, de prijs inclusief btw en het totaal. Het totaal is indicatief: de prijzen worden bij het afrekenen opnieuw berekend.",
        },
        {
          type: "tip",
          text: "Je mandje toont hoeveel er nog ontbreekt voor gratis thuislevering, als de apotheek die aanbiedt.",
          when: "homeDelivery",
        },
        {
          type: "faq",
          items: [
            {
              q: "“Je kunt niet meer van dit product bestellen”?",
              a: "Voor sommige producten geldt een maximum per bestelling, voor je veiligheid. Je apotheker vertelt je er meer over.",
            },
            {
              q: "“Je winkelmandje is vol”?",
              a: "Een mandje bevat een beperkt aantal verschillende producten. Verwijder er een om een ander toe te voegen.",
            },
          ],
        },
      ],
    },
    "change-cart": {
      title: "Aantallen wijzigen of producten verwijderen",
      summary:
        "Pas een aantal aan of verwijder een product, en los regels met te weinig voorraad op.",
      keywords: [
        "aantal",
        "wijzigen",
        "verwijderen",
        "wissen",
        "voorraad",
        "niet genoeg",
        "bijwerken",
        "leeg mandje",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Wijzig in je mandje het getal bij **Aantal** en druk op **Aanpassen**.",
            "Om een product weg te halen, druk je op **Verwijderen**.",
          ],
        },
        { type: "h", text: "Een product is in het rood gemarkeerd" },
        {
          type: "p",
          text: "De voorraad verandert in de loop van de dag. Is er niet genoeg van een product, dan zegt de regel het:",
        },
        {
          type: "list",
          items: [
            "**Niet genoeg voorraad voor dit aantal**: kies er minder.",
            "**Momenteel niet op voorraad**: verwijder het om de rest te bestellen.",
          ],
        },
        {
          type: "warn",
          text: "Je kunt afrekenen zodra elk gemarkeerd product verminderd of verwijderd is.",
        },
      ],
    },
    "list-from-app": {
      title: "Bestel je lijst uit de app",
      summary: "Stuur Mijn lijst uit de Android-app met één tik naar je mandje op de website.",
      keywords: [
        "app",
        "mijn lijst",
        "lijst",
        "link",
        "verlopen",
        "versturen",
        "bestel mijn lijst",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Open in de IGS-Pharma-app **Mijn lijst** en tik op **Bestel mijn lijst**.",
            "De website opent en toont je lijst met de prijzen en voorraad van vandaag.",
            "Druk op **In mijn winkelmandje**. Er wordt niets toegevoegd voor je erop drukt.",
            "Controleer de aantallen in je mandje en reken af.",
          ],
        },
        {
          type: "p",
          text: "Een lijst bevat tot 30 producten. Producten die nu niet besteld kunnen worden, zie je wel maar worden niet toegevoegd.",
        },
        {
          type: "warn",
          text: "De link is 15 minuten geldig. “Deze link is verlopen”? Tik in de app opnieuw op **Bestel mijn lijst**.",
        },
      ],
    },
    "place-order": {
      title: "Stap voor stap bestellen",
      summary: "Van je mandje tot je bestelnummer: wat er gebeurt bij het afrekenen.",
      keywords: [
        "afrekenen",
        "bestellen",
        "kopen",
        "bestelling plaatsen",
        "bevestigen",
        "gegevens",
        "gast",
        "zonder account",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Druk in je mandje op **Afrekenen**. We houden de producten nu voor je opzij.",
            "**Je bestelling**: controleer de producten en het totaal.",
            "**Afhalen of levering**: kies hoe je je bestelling wilt ontvangen.",
            "**Je gegevens**: je naam, e-mailadres en telefoonnummer.",
            "Druk op **Bestelling met betalingsverplichting**. Je betaalt in de volgende stap.",
          ],
          when: "homeDelivery",
        },
        {
          type: "steps",
          items: [
            "Druk in je mandje op **Afrekenen**. We houden de producten nu voor je opzij.",
            "**Je bestelling**: controleer de producten en het totaal.",
            "**Afhalen**: je haalt je bestelling gratis af in de apotheek.",
            "**Je gegevens**: je naam, e-mailadres en telefoonnummer.",
            "Druk op **Bestelling met betalingsverplichting**. Je betaalt in de volgende stap.",
          ],
          when: "!homeDelivery",
        },
        {
          type: "p",
          text: "We sturen de bevestiging naar je e-mailadres, en een bericht zodra je bestelling klaar is.",
        },
        {
          type: "tip",
          text: "Aangemeld? Het afrekenen vult je gegevens en je hoofdadres in. Je kunt ze nog wijzigen.",
          when: "accounts",
        },
        {
          type: "faq",
          items: [
            {
              q: "“De bezorgprijs is gewijzigd terwijl u bestelde”?",
              a: "De apotheek heeft intussen haar leveringsprijzen aangepast. Bekijk het nieuwe bedrag en bevestig opnieuw.",
            },
          ],
          when: "homeDelivery",
        },
        {
          type: "faq",
          items: [
            {
              q: "“Deze bestelling werd vervangen door een nieuwere”?",
              a: "Je bent opnieuw begonnen met afrekenen, bijvoorbeeld in een ander tabblad. Alleen het nieuwste telt: ga terug naar je mandje.",
            },
          ],
        },
      ],
    },
    reservation: {
      title: "We houden je producten 15 minuten opzij",
      summary:
        "Bij het afrekenen leggen we je producten apart; is de tijd om, begin dan gewoon opnieuw.",
      keywords: [
        "reservatie",
        "verlopen",
        "tijd",
        "timer",
        "opzij",
        "15 minuten",
        "vasthouden",
        "opnieuw beginnen",
      ],
      blocks: [
        {
          type: "p",
          text: "Wanneer je begint met afrekenen, leggen we je producten apart zodat niemand anders ze kan kopen. De pagina toont tot wanneer: “We houden deze producten voor je opzij tot …”.",
        },
        {
          type: "p",
          text: "Dat is **15 minuten**: ruim de tijd om je gegevens in te vullen en te betalen.",
        },
        { type: "h", text: "Je reservatie is verlopen" },
        {
          type: "steps",
          items: [
            "Druk op **Opnieuw beginnen**. Je mandje is er nog.",
            "We controleren de voorraad opnieuw en houden de producten nog eens 15 minuten opzij.",
          ],
        },
        {
          type: "tip",
          text: "Prijzen en voorraad worden opnieuw gecontroleerd, dus een regel kan nu als tekort gemarkeerd zijn. Zie [Je mandje wijzigen](/help/change-cart).",
        },
      ],
    },
    payment: {
      title: "Je bestelling betalen",
      summary: "Betaal veilig met Bancontact, Visa, Mastercard of Apple Pay via Mollie.",
      keywords: [
        "betalen",
        "betaling",
        "bancontact",
        "visa",
        "mastercard",
        "apple pay",
        "kaart",
        "mollie",
        "mislukt",
        "terugbetaling",
        "geld",
      ],
      blocks: [
        {
          type: "p",
          text: "Nadat je je bestelling hebt geplaatst, druk je op **Nu betalen**. Je betaalt op de beveiligde pagina van **Mollie**, onze betaalpartner. IGS-Pharma ziet je kaartgegevens nooit.",
        },
        {
          type: "list",
          items: ["Bancontact (kaart of app)", "Visa en Mastercard", "Apple Pay"],
        },
        { type: "h", text: "Na het betalen" },
        {
          type: "statuses",
          items: [
            {
              label: "Je betaling wordt verwerkt",
              text: "Je bank bevestigt nog. De pagina werkt zichzelf bij.",
              tone: "progress",
            },
            {
              label: "De betaling is niet gelukt",
              text: "Er is niets betaald en de bestelling is geannuleerd. Je mandje staat nog klaar: probeer opnieuw.",
              tone: "stop",
            },
            {
              label: "Betaald, we controleren de voorraad",
              text: "Heel soms raakte een product op hetzelfde moment op. We nemen contact met je op.",
              tone: "info",
            },
          ],
        },
        {
          type: "warn",
          text: "Tijdens de preview opent **Nu betalen** een **testbetaling** in plaats van Mollie: je kiest wat de bank antwoordt (betaald, mislukt, geannuleerd, verlopen, nog in behandeling, …) en ziet hoe je bestelling volgt. Er wordt niets aangerekend.",
        },
      ],
    },
    "pharmacist-check": {
      title: "Waarom een apotheker je bestelling controleert",
      summary:
        "Elke bestelling met een geneesmiddel wordt door een apotheker gecontroleerd voor ze wordt klaargemaakt.",
      keywords: [
        "apotheker",
        "controle",
        "nakijken",
        "geneesmiddel",
        "veiligheid",
        "advies",
        "waarom",
        "wachten",
      ],
      blocks: [
        {
          type: "p",
          text: "Ook zonder voorschrift is een geneesmiddel geen gewoon product. Daarom bekijkt een apotheker elke bestelling waarin er een zit, net als aan de toonbank.",
        },
        {
          type: "list",
          items: [
            "Zijn de hoeveelheden redelijk?",
            "Gaan de producten goed samen?",
            "Is extra advies nuttig voor jou?",
          ],
        },
        {
          type: "p",
          text: "Intussen heeft je bestelling de status **Bij de apotheker**.",
        },
        {
          type: "tip",
          text: "Heeft de apotheker een vraag, dan bellen we je op het telefoonnummer dat je bij het afrekenen gaf.",
        },
      ],
    },
    pickup: {
      title: "Je bestelling afhalen in de apotheek",
      summary: "Gratis afhalen in de apotheek, zodra we je laten weten dat je bestelling klaar is.",
      keywords: [
        "afhalen",
        "ophalen",
        "click and collect",
        "gratis",
        "winkel",
        "openingsuren",
        "klaar",
        "toonbank",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Kies bij het afrekenen **Afhalen in de apotheek** als je een keuze krijgt. Dat is altijd gratis.",
            "Wacht op onze e-mail: “Klaar om af te halen”.",
            "Kom tijdens de openingsuren naar de apotheek en geef je bestelnummer.",
          ],
        },
        {
          type: "p",
          text: "Het adres en de openingsuren van de apotheek staan bij het afrekenen en onderaan elke pagina.",
        },
        {
          type: "tip",
          text: "Houd de e-mail met je bestelnummer bij de hand: zo gaat het afhalen sneller.",
        },
      ],
    },
    "home-delivery": {
      title: "Thuislevering in België",
      summary: "Laat je bestelling overal in België leveren, en volg je pakje.",
      keywords: [
        "levering",
        "verzending",
        "thuis",
        "pakje",
        "sendcloud",
        "verzendkosten",
        "gratis levering",
        "adres",
        "belgië",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Kies bij het afrekenen **Levering aan huis in België**.",
            "Vul je straat en nummer, postcode (4 cijfers) en gemeente in.",
            "De leveringsprijs wordt bij het te betalen totaal geteld.",
          ],
        },
        {
          type: "p",
          text: "Biedt de apotheek gratis levering vanaf een bepaald bedrag, dan tonen je mandje en het afrekenen hoeveel er nog ontbreekt.",
        },
        { type: "h", text: "Je pakje volgen" },
        {
          type: "p",
          text: "Zodra je pakje vertrekt, toont je bestelpagina een **trackingnummer** en een link om het bij de vervoerder te volgen.",
        },
        { type: "warn", text: "We leveren alleen in België." },
      ],
    },
    "track-order": {
      title: "Je bestelling volgen",
      summary: "Je bestelpagina toont de status bij elke stap, ook zonder account.",
      keywords: ["status", "volgen", "waar is mijn bestelling", "tracking", "bestelnummer", "link"],
      blocks: [
        {
          type: "p",
          text: "Na het bestellen krijg je een pagina met je **bestelnummer** en de status. De link staat in je bevestigingsmail.",
        },
        {
          type: "warn",
          text: "Houd die link voor jezelf: wie hem heeft, ziet je bestelling zonder aan te melden.",
        },
        { type: "h", text: "Wat de statussen betekenen" },
        {
          type: "statuses",
          items: [
            {
              label: "Wacht op betaling",
              text: "Je bestelling is geregistreerd, nog niet betaald.",
              tone: "info",
            },
            {
              label: "Bij de apotheker",
              text: "Een apotheker controleert je bestelling.",
              tone: "progress",
            },
            {
              label: "Wordt klaargemaakt",
              text: "Het team verzamelt je producten.",
              tone: "progress",
            },
            { label: "Klaar om af te halen", text: "Kom ze ophalen in de apotheek.", tone: "done" },
            {
              label: "Onderweg",
              text: "Je pakje is vertrokken; volg het met de trackinglink.",
              tone: "progress",
            },
            { label: "Afgehaald of geleverd", text: "Helemaal klaar. Bedankt!", tone: "done" },
            {
              label: "Geannuleerd of verlopen",
              text: "De bestelling werd niet op tijd betaald of werd geannuleerd.",
              tone: "stop",
            },
          ],
        },
      ],
    },
    "order-history": {
      title: "Al je bestellingen bekijken",
      summary: "Met een account vind je elke bestelling terug, de nieuwste eerst.",
      keywords: [
        "bestellingen",
        "geschiedenis",
        "vorige bestellingen",
        "factuur",
        "vroeger",
        "mijn bestellingen",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Meld je aan en open **Mijn account**.",
            "Kies **Bestellingen**: nummer, datum, status en totaal van elke bestelling.",
            "Klik op een bestelnummer om de details te zien.",
          ],
        },
        {
          type: "tip",
          text: "Je bestellingen zijn persoonsgegevens: we kunnen je vragen opnieuw aan te melden voor we ze tonen.",
        },
      ],
    },
    "create-account": {
      title: "Een account aanmaken",
      summary: "Een account vult het afrekenen voor je in en bewaart al je bestellingen samen.",
      keywords: [
        "account",
        "registreren",
        "inschrijven",
        "aanmaken",
        "nieuw account",
        "e-mail bevestigen",
        "verifiëren",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Klik bovenaan op **Aanmelden**, daarna op **Maak er een aan**.",
            "Vul je naam, e-mailadres en een wachtwoord in (een paar woorden na elkaar onthoud je makkelijk), en ga akkoord met de voorwaarden.",
            "Open de e-mail die we je sturen en klik op de link om je adres te bevestigen.",
            "Meld je aan: je account is klaar.",
          ],
          when: "password",
        },
        {
          type: "steps",
          items: [
            "Klik bovenaan op **Aanmelden** en maak een account aan.",
            "Ga akkoord met de voorwaarden en vul je e-mailadres in. We sturen je een code van 6 cijfers.",
            "Typ de code om je adres te bevestigen.",
            "Voeg desgewenst een **passkey** toe: dan meld je je voortaan aan met je vingerafdruk, gezicht of schermvergrendeling.",
          ],
          when: "code",
        },
        {
          type: "tip",
          text: "Geen e-mail? Kijk ook in je ongewenste mail. De e-mail kan enkele minuten duren.",
        },
        {
          type: "warn",
          text: "Personeelsaccounts van de apotheek werken niet in de webshop: winkel met een ander e-mailadres.",
        },
      ],
    },
    "sign-in": {
      title: "Aanmelden, en als het niet lukt",
      summary: "Meld je aan op je account, en kom terug binnen als je je wachtwoord vergat.",
      keywords: [
        "aanmelden",
        "inloggen",
        "login",
        "wachtwoord",
        "vergeten",
        "herstellen",
        "code",
        "passkey",
        "geblokkeerd",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Klik bovenaan de pagina op **Aanmelden**.",
            "Vul je e-mailadres en wachtwoord in.",
          ],
          when: "password",
        },
        {
          type: "steps",
          items: [
            "Klik bovenaan de pagina op **Aanmelden**.",
            "Gebruik je **passkey**, of vul je e-mailadres in en typ de code van 6 cijfers die we je sturen.",
          ],
          when: "code",
        },
        { type: "h", text: "Wachtwoord vergeten?", when: "password" },
        {
          type: "steps",
          items: [
            "Klik op de aanmeldpagina op **Wachtwoord vergeten?**",
            "Vul je e-mailadres in en druk op **Link versturen**.",
            "Open de e-mail binnen 1 uur en kies een nieuw wachtwoord. Je wordt dan overal afgemeld, voor je veiligheid.",
          ],
          when: "password",
        },
        {
          type: "faq",
          items: [
            {
              q: "“Bevestig eerst je e-mailadres”?",
              a: "Je adres is nog niet bevestigd. We hebben je net een nieuwe link gestuurd.",
            },
            {
              q: "“Te veel pogingen”?",
              a: "Wacht voor je veiligheid even en probeer opnieuw.",
            },
          ],
        },
      ],
    },
    "details-and-addresses": {
      title: "Je gegevens en adressen",
      summary: "Bewaar je telefoonnummer en adressen, zodat het afrekenen zichzelf invult.",
      keywords: [
        "profiel",
        "gegevens",
        "naam",
        "telefoon",
        "adres",
        "adressen",
        "hoofdadres",
        "geboortedatum",
        "taal e-mails",
      ],
      blocks: [
        {
          type: "p",
          text: "In **Mijn account › Profiel** stel je je naam, telefoonnummer, de taal van onze e-mails en, als je wilt, je geboortedatum in.",
        },
        {
          type: "tip",
          text: "De taal van de e-mails verandert de taal van de website niet: gebruik daarvoor het taalmenu.",
        },
        { type: "h", text: "Je adressen" },
        {
          type: "steps",
          items: [
            "Open **Mijn account › Adressen** en vul **Een adres toevoegen** in.",
            "Geef het eventueel een naam, bijvoorbeeld Thuis of Werk.",
            "Vink **Maak dit mijn hoofdadres** aan: het afrekenen vult het voor je in.",
          ],
        },
        {
          type: "list",
          items: [
            "Tot 10 adressen, alleen in België (postcode van 4 cijfers).",
            "**Wijzigen**, **Maak hoofdadres** of **Verwijderen** naast elk adres.",
          ],
        },
        {
          type: "p",
          text: "Een balk “Vul uw gegevens aan” herinnert je aan wat ontbreekt. Druk op **Later** om hem te verbergen.",
        },
      ],
    },
    "account-security": {
      title: "Je account veilig houden",
      summary:
        "Wijzig je wachtwoord of passkeys, en meld je af op toestellen die je niet meer gebruikt.",
      keywords: [
        "beveiliging",
        "veilig",
        "wachtwoord",
        "wachtwoord wijzigen",
        "passkey",
        "toestellen",
        "afmelden",
        "gehackt",
      ],
      blocks: [
        {
          type: "p",
          text: "Open **Mijn account › Beveiliging**. Voor je veiligheid kunnen we je eerst vragen opnieuw aan te melden.",
        },
        {
          type: "list",
          items: [
            "**Je wachtwoord wijzigen**: vul je huidige wachtwoord in, daarna het nieuwe.",
            "**Afmelden op andere toestellen**: overal behalve waar je nu bent.",
          ],
          when: "password",
        },
        {
          type: "list",
          items: [
            "**Passkeys**: voeg de passkeys van je toestellen toe, geef ze een naam of verwijder ze.",
            "**Overal afmelden**: op al je toestellen, ook dit.",
          ],
          when: "code",
        },
        {
          type: "tip",
          text: "Gebruik een wachtwoord dat je nergens anders gebruikt. Een paar woorden na elkaar zijn lang genoeg en makkelijk te onthouden.",
          when: "password",
        },
        {
          type: "warn",
          text: "De apotheek vraagt nooit je wachtwoord of een code per telefoon of e-mail.",
        },
      ],
    },
    privacy: {
      title: "Je privacy en je gegevens",
      summary: "Kies wat we met je gegevens mogen doen, en vraag een kopie of wissing.",
      keywords: [
        "privacy",
        "gdpr",
        "avg",
        "gegevens",
        "cookies",
        "marketing",
        "toestemming",
        "wissen",
        "account verwijderen",
        "kopie",
      ],
      blocks: [
        {
          type: "p",
          text: "Gezondheidsgegevens verdienen extra zorg. We gebruiken je gegevens alleen om je bestellingen te verwerken en om de wettelijke plichten van een apotheek na te komen.",
        },
        { type: "h", text: "Je keuzes", when: "accounts" },
        {
          type: "p",
          text: "In **Mijn account › Privacy** geef of trek je op elk moment je toestemming in voor marketingmails en analytische cookies.",
          when: "accounts",
        },
        { type: "h", text: "Een kopie van je gegevens, of wissing" },
        {
          type: "steps",
          items: [
            "Druk in **Mijn account › Privacy** op **Kopie van mijn gegevens aanvragen** of **Wissing van mijn gegevens aanvragen**.",
            "De apotheek behandelt elke aanvraag met de hand en antwoordt binnen een maand.",
            "Volg de status van je aanvraag op dezelfde pagina.",
          ],
          when: "accounts",
        },
        {
          type: "p",
          text: "Schrijf naar het e-mailadres van de apotheek (onderaan elke pagina) voor een kopie of wissing van je gegevens. We antwoorden binnen een maand.",
          when: "!accounts",
        },
        {
          type: "warn",
          text: "Sommige gegevens, bijvoorbeeld over geneesmiddelen, moeten we wettelijk bewaren. We laten je weten wat gewist en wat bewaard wordt.",
        },
        {
          type: "p",
          text: "Lees alles in onze [privacyverklaring](/legal/privacy) en ons [cookiebeleid](/legal/cookies).",
        },
      ],
    },
    "medicine-safety": {
      title: "Geneesmiddelen veilig gebruiken",
      summary:
        "Lees de bijsluiter, vraag raad aan je apotheker, en weet wie je belt als we gesloten zijn.",
      keywords: [
        "geneesmiddel",
        "veilig",
        "bijsluiter",
        "bijwerkingen",
        "nood",
        "wachtdienst",
        "nacht",
        "112",
        "vergiftiging",
      ],
      blocks: [
        {
          type: "list",
          items: [
            "Lees altijd de bijsluiter en de waarschuwingen op de productpagina.",
            "Neem niet meer dan de aangegeven dosis, en let op wisselwerkingen met geneesmiddelen die je al neemt.",
            "Zwanger, borstvoeding, voor een kind of een chronische aandoening? Vraag eerst raad aan je apotheker.",
          ],
        },
        { type: "h", text: "Als de apotheek gesloten is" },
        {
          type: "statuses",
          items: [
            {
              label: "Apotheek van wacht: 0903 99 000",
              text: "Vind de dichtstbijzijnde apotheek die nu open is.",
              tone: "info",
            },
            {
              label: "Noodgeval: 112",
              text: "Voor een medisch noodgeval, dag en nacht.",
              tone: "stop",
            },
            {
              label: "Antigifcentrum: 070 245 245",
              text: "Als iemand per ongeluk een product heeft ingeslikt.",
              tone: "progress",
            },
          ],
        },
      ],
    },
    "trusted-pharmacy": {
      title: "Een legale online apotheek herkennen",
      summary: "Zo controleer je of een online apotheek, ook de onze, in België geregistreerd is.",
      keywords: [
        "legaal",
        "betrouwbaar",
        "vals",
        "fagg",
        "famhp",
        "eu-logo",
        "geregistreerd",
        "veilige website",
      ],
      blocks: [
        {
          type: "p",
          text: "Online worden valse geneesmiddelen verkocht. In België mogen alleen apotheken die geregistreerd zijn bij het **FAGG** (het federaal agentschap voor geneesmiddelen) geneesmiddelen online verkopen.",
        },
        {
          type: "steps",
          items: [
            "Zoek de gegevens van de apotheek: naam, adres, titularis-apotheker en vergunningsnummer. De onze staan onderaan elke pagina.",
            "Zoek het **gemeenschappelijke EU-logo** voor online apotheken.",
            "Klik op het logo: het moet leiden naar de vermelding van de apotheek op de lijst van het FAGG.",
          ],
        },
        {
          type: "warn",
          text: "Geen gegevens, veel te lage prijzen, of geneesmiddelen op voorschrift zonder voorschrift? Bestel niet.",
        },
      ],
    },
    contact: {
      title: "Contact met de apotheek",
      summary: "Bel of mail onze apothekers tijdens de openingsuren.",
      keywords: [
        "contact",
        "telefoon",
        "bellen",
        "e-mail",
        "vraag",
        "hulp",
        "klacht",
        "openingsuren",
        "adres",
      ],
      blocks: [
        {
          type: "p",
          text: "Het telefoonnummer, e-mailadres, adres en de openingsuren van de apotheek staan onderaan elke pagina, onder **Over deze apotheek**.",
        },
        {
          type: "tip",
          text: "Vermeld je bestelnummer als je vraag over een bestelling gaat: dan vinden we ze meteen.",
        },
        {
          type: "p",
          text: "Buiten de openingsuren: zie [Geneesmiddelen veilig gebruiken](/help/medicine-safety) voor de apotheek van wacht en de noodnummers.",
        },
      ],
    },
  },
};
