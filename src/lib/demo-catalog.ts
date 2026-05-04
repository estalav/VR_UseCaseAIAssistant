import type { CatalogEntry } from "@/lib/types";

export const demoCatalog: CatalogEntry[] = [
  {
    id: "sap-cash-application-fi-ar",
    title: "SAP Cash Application (FI-AR)",
    category: "Accounts Receivable",
    summary:
      "Automates the clearing and matching of incoming bank statement items to open receivables to reduce manual effort in accounts receivable.",
    businessValue:
      "Accelerates order-to-cash operations and lowers reconciliation workload for AR teams.",
    source: "Demo seed based on the example workflow",
  },
  {
    id: "sap-payment-advices-document-ai",
    title:
      "SAP S/4HANA Cloud Public Edition, processing of payment advices with SAP Document AI",
    category: "Finance Automation",
    summary:
      "Uses document intelligence to extract payment advice information and support downstream receivables processing.",
    businessValue:
      "Reduces manual document handling and improves data readiness for finance operations.",
    source: "Demo seed",
  },
  {
    id: "accounts-receivable-agent",
    title: "Accounts Receivable Agent",
    category: "AI Agent",
    summary:
      "A finance-focused agent that assists with receivables tasks, issue resolution, and operational guidance for AR teams.",
    businessValue:
      "Improves productivity for finance teams by automating repeated AR support tasks.",
    source: "Demo seed",
  },
  {
    id: "cash-management-agent-private-edition",
    title: "Cash Management Agent (for SAP S/4HANA Cloud Private Edition)",
    category: "Treasury",
    summary:
      "Supports cash visibility, treasury operations, and cash-related decisions inside SAP finance processes.",
    businessValue:
      "Improves cash awareness and reduces manual monitoring effort.",
    source: "Demo seed",
  },
  {
    id: "dispute-resolution-agent",
    title: "Dispute Resolution Agent",
    category: "AI Agent",
    summary:
      "Helps service teams investigate, summarize, and resolve invoice or payment disputes more efficiently.",
    businessValue:
      "Speeds up issue resolution and improves customer-facing response quality.",
    source: "Demo seed",
  },
  {
    id: "contract-accounting-add-on",
    title: "SAP Cash Application, add-on for contract accounting",
    category: "Receivables Extension",
    summary:
      "Extends cash application support for scenarios involving contract accounting and specialized receivables contexts.",
    businessValue:
      "Expands matching automation into contract-accounting-heavy business processes.",
    source: "Demo seed",
  },
  {
    id: "returnable-packaging-account-matching",
    title: "SAP Returnable Packaging Management, account matching",
    category: "Supply Chain Finance",
    summary:
      "Matches account-related packaging transactions and supports reconciliation workflows in returnable packaging scenarios.",
    businessValue:
      "Reduces reconciliation effort for packaging-related finance operations.",
    source: "Demo seed",
  },
];
