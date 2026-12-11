import { PERMISSIONS, hasPermission } from "@igs/rbac";
import { Alert, Container, Link, Stack } from "@igs/ui";

import { ImportUpload } from "../../../components/import-forms";
import { PageHeader } from "../../../components/page-header";
import { requireStaffActor } from "../../../server/actor";
import { ensureKernelConfigured } from "../../../server/kernel";

export const metadata = { title: "Import products · IGS-Pharma Platform" };

/**
 * Import products from a CSV file (igs-pharma#276): upload, check the preview, then apply. New CNKs
 * become drafts; existing products get missing names and barcodes. Medicines and stock are never
 * imported.
 */
export default async function ImportProductsPage() {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const canImport = hasPermission(actor.roles, PERMISSIONS.catalog.productsManage);

  return (
    <Container asChild size="lg">
      <main className="py-10">
        <Stack gap={6}>
          <Link href="/products">Back to products</Link>
          <PageHeader
            title="Import products"
            description="Add many products at once from a file your wholesaler or pharmacy software exports."
          />
          {canImport ? (
            <>
              <section aria-labelledby="import-how" className="flex flex-col gap-2">
                <h2 id="import-how" className="font-serif text-xl">
                  How it works
                </h2>
                <ul className="list-disc pl-5 text-sm">
                  <li>
                    Upload a CSV file (in Excel: File → Save as → CSV). The first line holds the
                    column names; each next line is one product.
                  </li>
                  <li>
                    A product needs its CNK and its Dutch and French name. A barcode, German and
                    English names, and a web price are optional.
                  </li>
                  <li>You see a preview first. Nothing changes until you apply it.</li>
                  <li>
                    New CNKs become <strong>draft</strong> products. Check them, then make them
                    active on the product page.
                  </li>
                  <li>
                    Existing products only get names and a barcode they don't have yet. Text typed
                    in the back-office is never overwritten.
                  </li>
                  <li>
                    Medicines are never imported from a file: they come from the official medicines
                    database (SAM) and a pharmacist checks them. Product type, legal status and VAT
                    are set by a pharmacist.
                  </li>
                  <li>Stock is never imported. Count stock on the Stock page.</li>
                </ul>
              </section>
              <ImportUpload />
            </>
          ) : (
            <Alert variant="error" title="You can't import products">
              Only the people who create products can import them.
            </Alert>
          )}
        </Stack>
      </main>
    </Container>
  );
}
