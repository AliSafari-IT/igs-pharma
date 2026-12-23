import type { HelpCopy } from "../model";

export const en: HelpCopy = {
  ui: {
    title: "Help Center",
    metaDescription:
      "Answers to every question about shopping at IGS-Pharma: searching, your cart, ordering, paying, pickup, delivery, your account and your privacy.",
    heroKicker: "Help Center",
    heroTitle: "How can we help you today?",
    heroIntro:
      "Step-by-step guides for everything you can do in our online pharmacy, from finding a product to collecting your order.",
    searchLabel: "Search the Help Center",
    searchPlaceholder: "For example: pay, pickup, password, delivery…",
    searchSubmit: "Search",
    searchShortcut: "Press / to search",
    searchResults: "{count} articles for “{q}”",
    searchResultsOne: "1 article for “{q}”",
    searchNone: "Nothing found for “{q}”.",
    searchNoneHint: "Try another word, or browse the topics below.",
    searchSuggestions: "Popular searches",
    searchClear: "Clear the search",
    searchKeyboardHint: "↓ to go to the results, Enter to open, Esc to go back",
    popularHeading: "Popular questions",
    topicsHeading: "Browse by topic",
    allArticlesHeading: "All help articles",
    articleCount: "{count} articles",
    articleCountOne: "1 article",
    browseTopic: "See the articles",
    contents: "Help articles",
    onThisPage: "On this page",
    related: "Related articles",
    previous: "Previous",
    next: "Next",
    backToHelp: "Help Center",
    documentsNav: "All help articles",
    stillNeedHelp: "Still have a question?",
    stillNeedHelpText:
      "Our pharmacists are happy to help you during opening hours, by phone or by e-mail.",
    callUs: "Call the pharmacy",
    mailUs: "Send an e-mail",
    emergency: "Outside opening hours",
    emergencyText: "Pharmacy on duty: 0903 99 000. In an emergency, call 112.",
    tip: "Good to know",
    warn: "Important",
    faq: "Frequently asked questions",
    readingTime: "{count} min read",
    footerLink: "Help Center",
    headerLink: "Help",
    suggestions: ["pickup", "pay", "delivery", "password", "CNK", "privacy"],
  },
  categories: {
    start: { title: "Getting started", blurb: "How the shop works, languages, the app." },
    find: { title: "Finding products", blurb: "Search, categories and product pages." },
    cart: { title: "Your cart", blurb: "Add, change and remove products." },
    order: { title: "Ordering and paying", blurb: "Checkout, payment, the pharmacist's check." },
    delivery: { title: "Pickup and delivery", blurb: "Collect at the pharmacy or get it at home." },
    follow: { title: "Following your order", blurb: "Order status, tracking and history." },
    account: { title: "Your account", blurb: "Sign up, sign in, details and security." },
    safety: { title: "Privacy and safety", blurb: "Your data, safe medicines, contacting us." },
  },
  articles: {
    "how-it-works": {
      title: "How IGS-Pharma works",
      summary:
        "Order online, a pharmacist checks your order, and you collect it or get it delivered.",
      keywords: ["start", "begin", "overview", "online pharmacy", "how to order", "steps"],
      blocks: [
        {
          type: "p",
          text: "IGS-Pharma is the online shop of a real Belgian pharmacy. You choose non-prescription products online, and the pharmacy team prepares your order with the same care as at the counter.",
        },
        { type: "h", text: "Your order in four steps" },
        {
          type: "steps",
          items: [
            "**Find your products**: search by name, brand or CNK code, or browse the categories.",
            "**Fill your cart and check out**: give your details and choose how you want to get your order.",
            "**A pharmacist checks your order** when it contains a medicine, before it is prepared.",
            "**Collect it or receive it**: we e-mail you when your order is ready at the pharmacy or on its way.",
          ],
        },
        {
          type: "tip",
          text: "You do not need an account to order. With an account, checkout fills in your details and you see all your orders in one place.",
          when: "accounts",
        },
        {
          type: "p",
          text: "Ordering online is not open yet: see [The shop is in preview](/help/shop-preview).",
          when: "!cart",
        },
        {
          type: "faq",
          items: [
            {
              q: "Can I order medicines that need a prescription?",
              a: "Not yet. The webshop sells non-prescription products only. For a prescription, visit the pharmacy.",
            },
            {
              q: "Who is behind the shop?",
              a: "A Belgian pharmacy with a pharmacist-titular. Its full details are at the bottom of every page, under “About this pharmacy”.",
            },
          ],
        },
      ],
    },
    "shop-preview": {
      title: "The shop is in preview",
      summary:
        "You can already look around and place a test order before the shop opens in 2027; real orders come at launch.",
      keywords: ["preview", "opening", "launch", "2027", "coming soon", "not open", "test"],
      blocks: [
        {
          type: "p",
          text: "Until the webshop officially opens in 2027, a yellow banner at the top of the page says it is a **preview**. Everything you see is real, but the shop is not operational yet.",
        },
        { type: "h", text: "What you can do in the preview" },
        {
          type: "list",
          items: [
            "Browse every category and search for products.",
            "Read product information, prices and stock.",
            "Fill your cart, place a test order and pay with a test payment: you choose what the bank answers.",
          ],
          when: "cart",
        },
        {
          type: "list",
          items: [
            "Browse every category and search for products.",
            "Read product information, prices and stock.",
          ],
          when: "!cart",
        },
        {
          type: "warn",
          text: "In the preview no money is charged, and no order is prepared or delivered.",
        },
        {
          type: "tip",
          text: "Need a product today? The pharmacy itself is open as usual: its address and opening hours are at the bottom of every page.",
        },
      ],
    },
    "language-and-theme": {
      title: "Change the language or switch to dark mode",
      summary: "The shop speaks Dutch, French, German and English, in a light or dark theme.",
      keywords: [
        "language",
        "nederlands",
        "français",
        "deutsch",
        "dark",
        "light",
        "theme",
        "night mode",
        "colours",
      ],
      blocks: [
        { type: "h", text: "Change the language" },
        {
          type: "steps",
          items: [
            "Click the two letters (NL, FR, DE or EN) at the top right of the page.",
            "Choose your language. You stay on the same page, now in that language.",
          ],
        },
        {
          type: "p",
          text: "Product texts come from the manufacturer. When a text is not available in your language yet, the page says so and shows it in another language.",
        },
        { type: "h", text: "Light or dark" },
        {
          type: "p",
          text: "Click the sun or moon button next to the language to switch. The shop remembers your choice on this device. Without a choice, it follows your device's setting.",
        },
        {
          type: "tip",
          text: "The language of our e-mails is a separate setting in your account, under [Your details](/help/details-and-addresses).",
          when: "accounts",
        },
      ],
    },
    "mobile-app": {
      title: "The shop on your phone",
      summary:
        "The website works on any phone, and the IGS-Pharma app for Android keeps your list.",
      keywords: ["app", "android", "mobile", "smartphone", "tablet", "download", "phone"],
      blocks: [
        {
          type: "p",
          text: "The website adapts to your screen. On a phone, a menu at the bottom gives you **Shop** and **Search** with one tap.",
        },
        {
          type: "p",
          text: "Your **Cart** is there too.",
          when: "cart",
        },
        {
          type: "p",
          text: "So is your **Account**.",
          when: "accounts",
        },
        { type: "h", text: "The IGS-Pharma app for Android" },
        {
          type: "list",
          items: [
            "Browse and search the whole range, and read product information.",
            "Keep **My list**: products you buy often, saved on your phone.",
            "Find the pharmacy's address, opening hours and phone number.",
          ],
        },
        {
          type: "p",
          text: "You order on the website: in the app, **Order my list** opens your list in the webshop. See [Order your list from the app](/help/list-from-app).",
          when: "cart",
        },
      ],
    },
    "search-products": {
      title: "Search for a product",
      summary: "Search by name, brand or CNK code, then sort and filter the results.",
      keywords: [
        "find",
        "search",
        "look for",
        "cnk",
        "barcode",
        "brand",
        "name",
        "not found",
        "results",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Type in the search field at the top of every page: a product name, a brand or a CNK code.",
            "Press Enter or the magnifier. Type at least 2 characters.",
            "Sort the results by relevance, name or price, or tick **In stock only**.",
          ],
        },
        {
          type: "tip",
          text: "The **CNK** is the 7-digit Belgian code of a pharmacy product. It is printed on the box and on your receipt, and it always finds the exact product.",
        },
        { type: "h", text: "Nothing found?" },
        {
          type: "list",
          items: [
            "Check the spelling, or try a shorter word (“ibupro” instead of the full name).",
            "Search for the brand or the active substance instead.",
            "Browse the categories: see [Browse categories](/help/browse-categories).",
            "Still nothing? The pharmacy can often order it: [contact us](/help/contact).",
          ],
        },
      ],
    },
    "browse-categories": {
      title: "Browse categories, sort and filter",
      summary:
        "Explore the range by category and narrow it down with sorting and the stock filter.",
      keywords: [
        "category",
        "categories",
        "menu",
        "sort",
        "filter",
        "price",
        "in stock",
        "cheapest",
      ],
      blocks: [
        {
          type: "p",
          text: "The menu under the header lists the main categories. Open one to see its products and, when it has them, its sub-categories.",
        },
        { type: "h", text: "Sort and filter" },
        {
          type: "list",
          items: [
            "**Sort by**: default, latest, name (A–Z), price low to high or high to low.",
            "**In stock only**: hides products that are out of stock right now.",
            "Press **Apply** to update the list; **Clear filters** resets it.",
          ],
        },
        {
          type: "p",
          text: "Long lists are split into pages: use the page numbers at the bottom. The path at the top (the breadcrumb) brings you back to a wider category.",
        },
      ],
    },
    "product-page": {
      title: "Understand a product page",
      summary:
        "Price, stock, CNK, description and warnings: what everything on a product page means.",
      keywords: [
        "product",
        "price",
        "vat",
        "stock",
        "leaflet",
        "warnings",
        "description",
        "low stock",
        "medicine",
      ],
      blocks: [
        {
          type: "list",
          items: [
            "**Price**: always including VAT. “Price to follow” means the pharmacy has not set it yet.",
            "**Stock**: “In stock”, “Only a few left” or “Out of stock”.",
            "**CNK**: the product's Belgian pharmacy code.",
            "**Description and warnings**: from the manufacturer. Read the warnings before use.",
          ],
        },
        {
          type: "warn",
          text: "For a medicine, the page reminds you to read the leaflet carefully. Ask your pharmacist when in doubt: see [Use medicines safely](/help/medicine-safety).",
        },
        {
          type: "p",
          text: "Press **Add to cart** to order it. See [Add products to your cart](/help/add-to-cart).",
          when: "cart",
        },
      ],
    },
    "add-to-cart": {
      title: "Add products to your cart",
      summary: "Put products in your cart from a product page and check the total.",
      keywords: ["cart", "basket", "add", "buy", "shopping bag", "order"],
      blocks: [
        {
          type: "steps",
          items: [
            "Open a product and press **Add to cart**.",
            "A message confirms it, and the number on the **Cart** button goes up.",
            "Open your cart with the Cart button at the top (or at the bottom on a phone).",
          ],
        },
        {
          type: "p",
          text: "Your cart shows each product, its price including VAT and the total. The total is indicative: prices are checked again at checkout.",
        },
        {
          type: "tip",
          text: "Your cart shows how much is missing for free home delivery, when the pharmacy offers it.",
          when: "homeDelivery",
        },
        {
          type: "faq",
          items: [
            {
              q: "“You cannot order more of this product”?",
              a: "Some products have a maximum per order, for your safety. Your pharmacist can tell you more.",
            },
            {
              q: "“Your cart is full”?",
              a: "A cart holds a limited number of different products. Remove one to add another.",
            },
          ],
        },
      ],
    },
    "change-cart": {
      title: "Change quantities or remove products",
      summary: "Update a quantity or remove a product, and fix lines that are short of stock.",
      keywords: [
        "quantity",
        "change",
        "remove",
        "delete",
        "stock",
        "not enough",
        "update",
        "empty cart",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "In your cart, change the number in **Quantity** and press **Update**.",
            "To take a product out, press **Remove**.",
          ],
        },
        { type: "h", text: "A product is marked in red" },
        {
          type: "p",
          text: "Stock changes during the day. When there is not enough of a product, the line says so:",
        },
        {
          type: "list",
          items: [
            "**Not enough in stock for this quantity**: choose fewer.",
            "**Out of stock at the moment**: remove it to order the rest.",
          ],
        },
        {
          type: "warn",
          text: "You can check out once every marked product is lowered or removed.",
        },
      ],
    },
    "list-from-app": {
      title: "Order your list from the app",
      summary: "Send My list from the Android app to your cart on the website in one tap.",
      keywords: ["app", "my list", "list", "link", "expired", "send", "order my list"],
      blocks: [
        {
          type: "steps",
          items: [
            "In the IGS-Pharma app, open **My list** and tap **Order my list**.",
            "The website opens and shows your list with today's prices and stock.",
            "Press **Add to my cart**. Nothing is added before you press it.",
            "Check the quantities in your cart and check out.",
          ],
        },
        {
          type: "p",
          text: "A list can hold up to 30 products. Products that cannot be ordered right now are shown but not added.",
        },
        {
          type: "warn",
          text: "The link is valid for 15 minutes. “This link has expired”? Tap **Order my list** in the app again.",
        },
      ],
    },
    "place-order": {
      title: "Place an order step by step",
      summary: "From your cart to your order number: what happens at checkout.",
      keywords: [
        "checkout",
        "order",
        "buy",
        "place order",
        "confirm",
        "details",
        "guest",
        "without account",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "In your cart, press **Checkout**. We now hold the products for you.",
            "**Your order**: check the products and the total.",
            "**Pickup or delivery**: choose how you want to get your order.",
            "**Your details**: your name, e-mail address and phone number.",
            "Press **Order with obligation to pay**. You pay in the next step.",
          ],
          when: "homeDelivery",
        },
        {
          type: "steps",
          items: [
            "In your cart, press **Checkout**. We now hold the products for you.",
            "**Your order**: check the products and the total.",
            "**Pickup**: you collect your order at the pharmacy, free of charge.",
            "**Your details**: your name, e-mail address and phone number.",
            "Press **Order with obligation to pay**. You pay in the next step.",
          ],
          when: "!homeDelivery",
        },
        {
          type: "p",
          text: "We send the confirmation to your e-mail address, and another message when your order is ready.",
        },
        {
          type: "tip",
          text: "Signed in? Checkout fills in your details and your primary address. You can still change them.",
          when: "accounts",
        },
        {
          type: "faq",
          items: [
            {
              q: "“The delivery price changed while you were ordering”?",
              a: "The pharmacy updated its delivery prices meanwhile. Check the new amount and confirm again.",
            },
          ],
          when: "homeDelivery",
        },
        {
          type: "faq",
          items: [
            {
              q: "“This checkout was replaced by a newer one”?",
              a: "You started checkout again, for example in another tab. Only the newest one counts: go back to your cart.",
            },
          ],
        },
      ],
    },
    reservation: {
      title: "We hold your products for 15 minutes",
      summary:
        "At checkout we keep your products aside; when the time runs out, simply start again.",
      keywords: [
        "reservation",
        "expired",
        "time",
        "timer",
        "held",
        "15 minutes",
        "hold",
        "start again",
      ],
      blocks: [
        {
          type: "p",
          text: "When you start checkout, we set your products aside so nobody else can buy them. The page shows until when: “We keep these products for you until …”.",
        },
        {
          type: "p",
          text: "That is **15 minutes**: plenty of time to fill in your details and pay.",
        },
        { type: "h", text: "Your reservation has expired" },
        {
          type: "steps",
          items: [
            "Press **Start again**. Your cart is still there.",
            "We check the stock again and hold the products for another 15 minutes.",
          ],
        },
        {
          type: "tip",
          text: "Prices and stock are checked again when you restart, so a line may now be marked as short. See [Change your cart](/help/change-cart).",
        },
      ],
    },
    payment: {
      title: "Pay for your order",
      summary: "Pay securely with Bancontact, Visa, Mastercard or Apple Pay through Mollie.",
      keywords: [
        "pay",
        "payment",
        "bancontact",
        "visa",
        "mastercard",
        "apple pay",
        "card",
        "mollie",
        "failed",
        "refund",
        "money",
      ],
      blocks: [
        {
          type: "p",
          text: "After you place your order, press **Pay now**. You pay on the secure page of **Mollie**, our payment provider. IGS-Pharma never sees your card details.",
        },
        {
          type: "list",
          items: ["Bancontact (card or app)", "Visa and Mastercard", "Apple Pay"],
        },
        { type: "h", text: "After paying" },
        {
          type: "statuses",
          items: [
            {
              label: "Your payment is being processed",
              text: "Your bank is still confirming. The page updates by itself.",
              tone: "progress",
            },
            {
              label: "The payment did not go through",
              text: "Nothing was paid and the order was cancelled. Your cart is still ready: try again.",
              tone: "stop",
            },
            {
              label: "Paid, we are checking stock",
              text: "In rare cases a product ran out at the same moment. We contact you.",
              tone: "info",
            },
          ],
        },
        {
          type: "warn",
          text: "During the preview, **Pay now** opens a **test payment** instead of Mollie: you choose what the bank answers (paid, failed, cancelled, timed out, still pending, …) and see how your order follows. Nothing is charged.",
        },
      ],
    },
    "pharmacist-check": {
      title: "Why a pharmacist checks your order",
      summary: "Every order with a medicine is checked by a pharmacist before it is prepared.",
      keywords: ["pharmacist", "check", "review", "medicine", "safety", "advice", "why", "delay"],
      blocks: [
        {
          type: "p",
          text: "Even without a prescription, a medicine is not an ordinary product. That is why a pharmacist looks at every order that contains one, just as at the counter.",
        },
        {
          type: "list",
          items: [
            "Are the quantities reasonable?",
            "Do the products go well together?",
            "Is extra advice useful for you?",
          ],
        },
        {
          type: "p",
          text: "While this happens, your order shows the status **With the pharmacist**.",
        },
        {
          type: "tip",
          text: "When the pharmacist has a question, we call you on the phone number you gave at checkout.",
        },
      ],
    },
    pickup: {
      title: "Pick up your order at the pharmacy",
      summary: "Free pickup at the pharmacy, as soon as we tell you your order is ready.",
      keywords: [
        "pickup",
        "collect",
        "click and collect",
        "free",
        "store",
        "opening hours",
        "ready",
        "counter",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "At checkout, choose **Pickup at the pharmacy** when you are offered a choice. It is always free.",
            "Wait for our e-mail: “Ready for pickup”.",
            "Come to the pharmacy during opening hours and give your order number.",
          ],
        },
        {
          type: "p",
          text: "The pharmacy's address and opening hours are shown at checkout and at the bottom of every page.",
        },
        {
          type: "tip",
          text: "Keep the e-mail with your order number at hand: it makes collecting quicker.",
        },
      ],
    },
    "home-delivery": {
      title: "Home delivery in Belgium",
      summary: "Get your order delivered anywhere in Belgium, and follow your parcel.",
      keywords: [
        "delivery",
        "shipping",
        "home",
        "parcel",
        "sendcloud",
        "postage",
        "free delivery",
        "address",
        "belgium",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "At checkout, choose **Home delivery in Belgium**.",
            "Enter your street and number, postal code (4 digits) and city.",
            "The delivery price is added to the total you pay.",
          ],
        },
        {
          type: "p",
          text: "When the pharmacy offers free delivery from a certain amount, your cart and checkout show how much is missing.",
        },
        { type: "h", text: "Follow your parcel" },
        {
          type: "p",
          text: "When your parcel leaves, your order page shows a **tracking number** and a link to follow it at the carrier.",
        },
        { type: "warn", text: "We deliver in Belgium only." },
      ],
    },
    "track-order": {
      title: "Follow your order",
      summary: "Your order page shows the status at every step, even without an account.",
      keywords: [
        "status",
        "track",
        "where is my order",
        "follow",
        "tracking",
        "order number",
        "link",
      ],
      blocks: [
        {
          type: "p",
          text: "After ordering, you get a page with your **order number** and the status. The link is in your confirmation e-mail.",
        },
        {
          type: "warn",
          text: "Keep that link private: it lets anyone who has it see your order, without signing in.",
        },
        { type: "h", text: "What the statuses mean" },
        {
          type: "statuses",
          items: [
            {
              label: "Waiting for payment",
              text: "Your order is registered, not paid yet.",
              tone: "info",
            },
            {
              label: "With the pharmacist",
              text: "A pharmacist checks your order.",
              tone: "progress",
            },
            { label: "Being prepared", text: "The team gathers your products.", tone: "progress" },
            {
              label: "Ready for pickup",
              text: "Come and collect it at the pharmacy.",
              tone: "done",
            },
            {
              label: "On its way",
              text: "Your parcel has left; follow it with the tracking link.",
              tone: "progress",
            },
            { label: "Collected or delivered", text: "All done. Thank you!", tone: "done" },
            {
              label: "Cancelled or expired",
              text: "The order was not paid in time or was cancelled.",
              tone: "stop",
            },
          ],
        },
      ],
    },
    "order-history": {
      title: "See all your orders",
      summary: "With an account, find every order you placed, newest first.",
      keywords: ["orders", "history", "previous orders", "invoice", "past", "my orders"],
      blocks: [
        {
          type: "steps",
          items: [
            "Sign in and open **My account**.",
            "Choose **Orders**: number, date, status and total of each order.",
            "Click an order number to see its details.",
          ],
        },
        {
          type: "tip",
          text: "Your orders are personal data: we may ask you to sign in again before showing them.",
        },
      ],
    },
    "create-account": {
      title: "Create an account",
      summary: "An account fills in checkout for you and keeps all your orders together.",
      keywords: [
        "account",
        "register",
        "sign up",
        "create",
        "new account",
        "confirm email",
        "verify",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Click **Sign in** at the top, then **Create one**.",
            "Enter your name, e-mail address and a password (a few words in a row is easy to remember), and agree to the terms.",
            "Open the e-mail we send you and click the link to confirm your address.",
            "Sign in: your account is ready.",
          ],
          when: "password",
        },
        {
          type: "steps",
          items: [
            "Click **Sign in** at the top, then create an account.",
            "Agree to the terms and enter your e-mail address. We send you a 6-digit code.",
            "Type the code to confirm your address.",
            "Add a **passkey** if you like: next time you sign in with your fingerprint, face or screen lock.",
          ],
          when: "code",
        },
        {
          type: "tip",
          text: "No e-mail? Check your junk mail. The e-mail can take a few minutes.",
        },
        {
          type: "warn",
          text: "Staff accounts of the pharmacy do not work in the webshop: shop with another e-mail address.",
        },
      ],
    },
    "sign-in": {
      title: "Sign in, and when it does not work",
      summary: "Sign in to your account, and get back in when you forgot your password.",
      keywords: [
        "sign in",
        "log in",
        "login",
        "password",
        "forgot",
        "reset",
        "code",
        "passkey",
        "locked",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Click **Sign in** at the top of the page.",
            "Enter your e-mail address and password.",
          ],
          when: "password",
        },
        {
          type: "steps",
          items: [
            "Click **Sign in** at the top of the page.",
            "Use your **passkey**, or enter your e-mail address and type the 6-digit code we send you.",
          ],
          when: "code",
        },
        { type: "h", text: "Forgotten your password?", when: "password" },
        {
          type: "steps",
          items: [
            "On the sign-in page, click **Forgotten your password?**",
            "Enter your e-mail address and press **Send link**.",
            "Open the e-mail within 1 hour and choose a new password. You are then signed out everywhere, for your safety.",
          ],
          when: "password",
        },
        {
          type: "faq",
          items: [
            {
              q: "“Confirm your e-mail address first”?",
              a: "Your address is not confirmed yet. We have just sent you a new link.",
            },
            {
              q: "“Too many attempts”?",
              a: "For your safety, wait a moment and try again.",
            },
          ],
        },
      ],
    },
    "details-and-addresses": {
      title: "Your details and addresses",
      summary: "Save your phone number and addresses so checkout fills itself in.",
      keywords: [
        "profile",
        "details",
        "name",
        "phone",
        "address",
        "addresses",
        "primary",
        "birth date",
        "e-mail language",
      ],
      blocks: [
        {
          type: "p",
          text: "In **My account › Profile** you set your name, phone number, the language of our e-mails and, if you wish, your date of birth.",
        },
        {
          type: "tip",
          text: "The e-mail language does not change the website's language: use the language menu for that.",
        },
        { type: "h", text: "Your addresses" },
        {
          type: "steps",
          items: [
            "Open **My account › Addresses** and fill in **Add an address**.",
            "Give it a name if you like, for example Home or Work.",
            "Tick **Make this my primary address**: checkout fills it in for you.",
          ],
        },
        {
          type: "list",
          items: [
            "Up to 10 addresses, in Belgium only (postcode of 4 digits).",
            "**Change**, **Make primary** or **Remove** next to each address.",
          ],
        },
        {
          type: "p",
          text: "A banner “Complete your details” reminds you of what is missing. Press **Later** to hide it.",
        },
      ],
    },
    "account-security": {
      title: "Keep your account safe",
      summary: "Change your password or passkeys, and sign out on devices you no longer use.",
      keywords: [
        "security",
        "safe",
        "password",
        "change password",
        "passkey",
        "devices",
        "sign out",
        "hacked",
      ],
      blocks: [
        {
          type: "p",
          text: "Open **My account › Security**. For your safety, we may ask you to sign in again first.",
        },
        {
          type: "list",
          items: [
            "**Change your password**: enter your current password, then the new one.",
            "**Sign out on other devices**: everywhere except where you are now.",
          ],
          when: "password",
        },
        {
          type: "list",
          items: [
            "**Passkeys**: add, rename or remove the passkeys of your devices.",
            "**Sign out everywhere**: on all your devices, this one included.",
          ],
          when: "code",
        },
        {
          type: "tip",
          text: "Use a password that you use nowhere else. A few words in a row are long enough and easy to remember.",
          when: "password",
        },
        {
          type: "warn",
          text: "The pharmacy never asks for your password or a code by phone or e-mail.",
        },
      ],
    },
    privacy: {
      title: "Your privacy and your data",
      summary: "Choose what we may do with your data, and ask for a copy or erasure.",
      keywords: [
        "privacy",
        "gdpr",
        "data",
        "cookies",
        "marketing",
        "consent",
        "erase",
        "delete account",
        "copy",
      ],
      blocks: [
        {
          type: "p",
          text: "Health data deserves extra care. We only use your data to handle your orders and to meet the legal obligations of a pharmacy.",
        },
        { type: "h", text: "Your choices", when: "accounts" },
        {
          type: "p",
          text: "In **My account › Privacy** you give or withdraw consent for marketing e-mails and for analytics cookies, at any time.",
          when: "accounts",
        },
        { type: "h", text: "A copy of your data, or erasure" },
        {
          type: "steps",
          items: [
            "In **My account › Privacy**, press **Request a copy of my data** or **Request erasure of my data**.",
            "The pharmacy handles every request by hand and answers within one month.",
            "Follow the request's status on the same page.",
          ],
          when: "accounts",
        },
        {
          type: "p",
          text: "Write to the pharmacy's e-mail address (bottom of every page) to ask for a copy or erasure of your data. We answer within one month.",
          when: "!accounts",
        },
        {
          type: "warn",
          text: "Some records, for example about medicines, must be kept by law. We tell you what is erased and what is kept.",
        },
        {
          type: "p",
          text: "Read everything in our [privacy statement](/legal/privacy) and [cookie policy](/legal/cookies).",
        },
      ],
    },
    "medicine-safety": {
      title: "Use medicines safely",
      summary: "Read the leaflet, ask your pharmacist, and know whom to call when we are closed.",
      keywords: [
        "medicine",
        "safe",
        "leaflet",
        "side effects",
        "emergency",
        "on duty",
        "night",
        "112",
        "poison",
      ],
      blocks: [
        {
          type: "list",
          items: [
            "Always read the leaflet and the warnings on the product page.",
            "Do not take more than the dose stated, and check for interactions with medicines you already take.",
            "Pregnant, breastfeeding, buying for a child or a chronic condition? Ask your pharmacist first.",
          ],
        },
        { type: "h", text: "When the pharmacy is closed" },
        {
          type: "statuses",
          items: [
            {
              label: "Pharmacy on duty: 0903 99 000",
              text: "Find the nearest pharmacy that is open now.",
              tone: "info",
            },
            {
              label: "Emergency: 112",
              text: "For a medical emergency, day and night.",
              tone: "stop",
            },
            {
              label: "Anti-Poison Centre: 070 245 245",
              text: "If someone swallowed a product by mistake.",
              tone: "progress",
            },
          ],
        },
      ],
    },
    "trusted-pharmacy": {
      title: "Recognise a legal online pharmacy",
      summary: "How to check that an online pharmacy, including ours, is registered in Belgium.",
      keywords: [
        "legal",
        "trusted",
        "fake",
        "famhp",
        "afmps",
        "fagg",
        "eu logo",
        "registered",
        "safe website",
      ],
      blocks: [
        {
          type: "p",
          text: "Fake medicines are sold online. In Belgium, only pharmacies registered with the **FAMHP** (the federal medicines agency) may sell medicines online.",
        },
        {
          type: "steps",
          items: [
            "Look for the pharmacy's details: name, address, pharmacist-titular and authorisation number. Ours are at the bottom of every page.",
            "Look for the **EU common logo** for online pharmacies.",
            "Click the logo: it must lead to the pharmacy's entry on the FAMHP list.",
          ],
        },
        {
          type: "warn",
          text: "No details, prices far too low, or prescription medicines without a prescription? Do not order.",
        },
      ],
    },
    contact: {
      title: "Contact the pharmacy",
      summary: "Call or e-mail our pharmacists during opening hours.",
      keywords: [
        "contact",
        "phone",
        "call",
        "email",
        "question",
        "help",
        "complaint",
        "opening hours",
        "address",
      ],
      blocks: [
        {
          type: "p",
          text: "The pharmacy's phone number, e-mail address, address and opening hours are at the bottom of every page, under **About this pharmacy**.",
        },
        {
          type: "tip",
          text: "Mention your order number when your question is about an order: we find it straight away.",
        },
        {
          type: "p",
          text: "Outside opening hours, see [Use medicines safely](/help/medicine-safety) for the pharmacy on duty and emergency numbers.",
        },
      ],
    },
  },
};
