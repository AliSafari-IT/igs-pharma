// The built-in draft legal texts in English (see `../legal-defaults.ts`).

export const terms = `These terms apply to every order placed in the online shop of {{name}}. Please read them before you order. By placing an order you accept the version of these terms that is online at that moment.

## 1. Who we are

The online shop is run by **{{legalName}}**, a pharmacy open to the public:

- Address: {{address}}
- Phone: {{phone}}
- E-mail: [{{email}}](mailto:{{email}})
- VAT number: {{vatNumber}}
- Pharmacist-titular: {{pharmacistTitular}}
- Authorisation number of the pharmacy: {{authorisationNumber}}

The pharmacy is supervised by the Federal Agency for Medicines and Health Products (FAMHP). Its pharmacists are members of the Order of Pharmacists and follow its code of ethics.

## 2. What the shop offers

- We sell **medicines that do not need a prescription** (OTC), as well as health, care and hygiene products, food supplements and medical devices.
- We do not sell prescription medicines online. Prescription medicines can only be collected at the pharmacy.
- Products are offered as long as they are in stock. The photos are illustrative; the information on the product page and on the packaging is what counts.
- We deliver to addresses in **Belgium** only. You can also collect your order at the pharmacy.

## 3. Medicines and your safety

- Always read the package leaflet before using a medicine. If you have any doubt, ask a pharmacist: by phone, by e-mail or at the pharmacy.
- A pharmacist checks every order that contains a medicine. We may ask you questions, limit the quantity or refuse (part of) an order when that is needed to protect your health or to prevent misuse. In that case you pay nothing for what is refused.
- Medicines may only be ordered by persons aged **18 or over**, for themselves or for someone in their care.
- The information in the shop does not replace the advice of a doctor or pharmacist.

## 4. How an order is made

1. You choose your products and check your cart.
2. You enter your details, choose delivery or pickup, and see the total price including VAT and any delivery cost.
3. You confirm the order with an obligation to pay and pay online.
4. We send you an e-mail confirming that we received your order. The contract is concluded once we confirm the order after any pharmaceutical check.

You can order with or without an account. Keep your sign-in details to yourself: you are responsible for what is done with your account.

## 5. Prices and payment

- All prices are in euro and **include VAT**. Delivery costs, if any, are shown before you confirm your order.
- The price that applies is the one shown when you confirm the order. Obvious errors (for example a clearly wrong price) do not bind us; we will then contact you and you may cancel free of charge.
- Payment is handled by our payment provider Mollie, with the methods shown at checkout (for example Bancontact). We never see or store your card details.
- If the payment fails, the order is not processed.

## 6. Delivery and pickup

- **Pickup at the pharmacy:** we let you know by e-mail when your order is ready. Bring your order number. We keep the order for 7 days; after that it is cancelled and refunded.
- **Home delivery:** we ship with a carrier within Belgium. The delivery time shown is an estimate; we deliver within 30 days at the latest. If we cannot, you may cancel the order and we refund what you paid.
- Some products (for example products that must be kept cold) can only be collected at the pharmacy. The product page says so.
- The risk passes to you when you or someone you named receives the parcel. Check the parcel on receipt and tell us within 7 days if it is damaged or incomplete.

## 7. Right of withdrawal

As a consumer you may withdraw from your purchase within **14 days** of receiving the products, without giving a reason.

**How:** tell us before the 14 days are over, by e-mail to [{{email}}](mailto:{{email}}) or by letter, for example with this sentence: "I hereby withdraw from my purchase of the following products: [products], ordered on [date], order number [number], name, address, date."

**Returning the products:** send them back, or bring them to the pharmacy, within 14 days of telling us. The cost of sending them back is yours. We refund the price and the standard delivery cost within 14 days of receiving your withdrawal, with the same payment method; we may wait until we have the products back.

**Exceptions:** for the protection of health and hygiene, the right of withdrawal does **not** apply to:

- medicines, medical devices, food supplements and care products that were sealed and whose seal or packaging was opened after delivery;
- products that spoil quickly or must be kept cold;
- products made or prepared to your specifications.

Returned products must be complete, unused and in their original, undamaged packaging. A returned medicine is never sold again: it is destroyed safely.

## 8. Legal guarantee

Products must be as described and fit for normal use. If a product is defective, you are entitled to the legal guarantee of conformity of **two years** from delivery (for products that keep for a shorter time, until their expiry date). Tell us within two months of finding the defect. We will then repair, replace or refund the product.

## 9. Product recalls

If a product you bought is recalled by the manufacturer or the authorities, we contact you using the details of your order and explain what to do.

## 10. Liability

We do our best to keep the shop accurate and available. We are not liable for indirect damage, nor for damage caused by using a product against the package leaflet or the advice of a doctor or pharmacist. Nothing in these terms limits our liability where the law does not allow it, in particular for death or bodily injury caused by our fault or for intent or gross negligence.

## 11. Personal data

We process your personal data as set out in our [privacy policy](/legal/privacy). The cookies we use are listed in our [cookie policy](/legal/cookies).

## 12. Questions and complaints

Contact us first: by phone on {{phone}}, by e-mail to [{{email}}](mailto:{{email}}) or at the pharmacy. We answer within 5 working days.

If we cannot find a solution together, you can turn free of charge to the Consumer Mediation Service, North Gate II, Boulevard du Roi Albert II 8, 1000 Brussels, [mediationconsommateur.be](https://mediationconsommateur.be). Complaints about the practice of a pharmacist can be addressed to the Order of Pharmacists.

## 13. Applicable law

These terms are governed by Belgian law. Any dispute is brought before the competent Belgian courts; as a consumer you keep the protection of the law of your country of residence.

## 14. Changes

We may change these terms. The version that applies to an order is the one that was online when you placed it. Earlier versions are available on request.
`;

export const privacy = `This policy explains which personal data {{name}} processes when you visit our online shop or order from us, why we do so, and what your rights are. We handle your data with the care and confidentiality expected of a pharmacy.

## 1. Who is responsible

The controller of your personal data is **{{legalName}}**, {{address}}, VAT {{vatNumber}}.

For any question about your data, write to [privacy@igs-pharma.be](mailto:privacy@igs-pharma.be) or to the address above.

## 2. What we process, why, and on which basis

| Purpose | Data | Legal basis |
| --- | --- | --- |
| Your account | name, e-mail address, phone, addresses, sign-in data (password or passkey) | contract |
| Handling your order: preparation, payment, delivery or pickup, invoice | identity and contact details, delivery address, products ordered, payment status | contract; legal obligation (accounting) |
| Pharmaceutical check of orders with medicines | the medicines ordered and the answers you give a pharmacist | legal obligation of the pharmacist and provision of health care (GDPR art. 9(2)(h)) |
| Customer service and complaints | your messages and our answers | contract; legitimate interest |
| Product recalls | contact details and products bought | legal obligation; protection of your health |
| Security of the shop and fraud prevention | technical data (IP address, browser, time of access), sign-in events | legitimate interest |
| News and offers by e-mail | e-mail address, language | your consent, which you can withdraw at any time |

What you order from a pharmacy can say something about your health. We treat it as **health data**: only staff who need it to handle your order can see it, and pharmacists are bound by professional secrecy.

We do not use your data to make automated decisions about you, and we do not build profiles for advertising.

## 3. Who receives your data

Only those who need it to provide our service, under a contract that obliges them to protect it:

- our payment provider **Mollie** (payments);
- our shipping partner **Sendcloud** and the carrier that delivers your parcel (name, address, phone or e-mail for delivery notices);
- the providers that host the shop and send our e-mails, within the European Union;
- our accountant, for the accounting records;
- authorities, when the law requires it (for example the FAMHP for a recall).

We never sell your data and never pass it on for marketing by others.

## 4. Outside the European Union

We keep your data within the European Economic Area. If a provider would ever process data outside it, we only allow that with the safeguards the GDPR requires (for example the European Commission's standard contractual clauses).

## 5. How long we keep it

- **Account:** as long as you keep it. You can close it at any time; we then delete or anonymise your data, apart from what we must keep by law.
- **Orders and invoices:** 10 years, as Belgian accounting law requires.
- **Pharmaceutical records:** as long as the rules for pharmacies require.
- **Proof of a consent:** 5 years after you withdraw it.
- **Security logs:** up to 12 months.
- **Questions and complaints:** up to 2 years after they are closed.

## 6. Security

We protect your data with technical and organisational measures: encrypted connections, strictly limited access for staff with two-step sign-in, logging of who views personal data, and regular backups. No system is perfectly secure; if a data breach puts your rights at risk, we inform you and the Data Protection Authority as the law requires.

## 7. Your rights

You have the right to:

- **access** your data and receive a copy;
- have incorrect data **corrected**;
- have your data **erased**, unless we must keep it by law;
- **restrict** its processing;
- **object** to processing based on our legitimate interest;
- receive the data you gave us in a usable format (**portability**);
- **withdraw** a consent at any time, without affecting what was done before.

Signed in, you can do most of this yourself on the [privacy page of your account](/account/privacy). Otherwise write to [privacy@igs-pharma.be](mailto:privacy@igs-pharma.be). We answer within one month and may ask you to prove your identity first.

If you think we do not respect your rights, you may file a complaint with the **Data Protection Authority**, Rue de la Presse 35, 1000 Brussels, [dataprotectionauthority.be](https://www.dataprotectionauthority.be).

## 8. Children

The shop is meant for adults. We do not knowingly collect data of children under 16 without the consent of a parent or guardian.

## 9. Cookies

Which cookies we use, and why, is explained in our [cookie policy](/legal/cookies).

## 10. Changes

We may update this policy, for example when we offer a new service. The date of the version in force is shown at the top of this page. If a change matters to you, we tell you by e-mail or in the shop.
`;

export const cookies = `This page explains which cookies and similar technologies the online shop of {{name}} uses.

## 1. What are cookies?

Cookies are small text files a website stores in your browser. Similar technologies, such as the browser's local storage, work the same way. We call them all "cookies" here.

## 2. Only what the shop needs

We only use cookies that are **necessary** for the shop to work or that remember a choice you made. We do **not** use advertising cookies, we do not track you across other websites and we do not share cookie data with advertisers or social networks.

Under Belgian law these cookies need no consent. Should we ever want to use other cookies (for example to measure visits), we will first ask your permission and you will be able to refuse them as easily as accept them.

## 3. The cookies we use

| Name | What it does | How long |
| --- | --- | --- |
| __Host-igs-cart | Remembers what is in your cart | 30 days |
| __Host-igs-c.* | Keeps you signed in to your account securely | until you sign out, at most 30 days |
| NEXT_LOCALE | Remembers the language you chose | until you close your browser |
| igs_theme | Remembers whether you chose a light or dark display | 1 year |
| igs_opening_soon_seen | Remembers that you saw the "opening soon" page | 7 days |
| igs-promo-seen (local storage) | Remembers that you saw the "What's new" video, so it is not shown again | until you clear it |

## 4. Payment

When you pay, you go to the secure page of our payment provider Mollie. Mollie sets its own necessary cookies there, under its own policy.

## 5. Managing cookies

You can view and delete cookies in your browser's settings, and block them. If you block the necessary cookies, the cart and signing in will no longer work.

## 6. Questions

For questions about cookies or your personal data, see our [privacy policy](/legal/privacy) or write to [privacy@igs-pharma.be](mailto:privacy@igs-pharma.be).
`;
