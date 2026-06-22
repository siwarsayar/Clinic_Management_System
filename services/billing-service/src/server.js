const { grpc, loadProto, grpcError } = require("../../../src/common/grpc");
const { openDatabase } = require("../../../src/common/sqlite");
const { createProducer, startConsumer } = require("../../../src/common/kafka");

const proto = loadProto("billing.proto");
const db = openDatabase(process.env.BILLING_DB || "./data/billing.sqlite");
let producer;

async function initDb() {
  await db.run(`
    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      appointment_id INTEGER NOT NULL,
      patient_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(appointment_id)
    )
  `);
}

function toInvoice(row) {
  return {
    id: row.id,
    appointment_id: row.appointment_id,
    patient_id: row.patient_id,
    amount: row.amount,
    status: row.status,
    created_at: row.created_at
  };
}

function defaultAmountBySpecialty(specialty) {
  const prices = {
    cardiologie: 95,
    dermatologie: 70,
    pediatrie: 55,
    radiologie: 120
  };
  return prices[String(specialty || "").toLowerCase()] || 60;
}

async function createInvoiceRecord({ appointment_id, patient_id, amount }) {
  const existing = await db.get("SELECT * FROM invoices WHERE appointment_id = ?", [appointment_id]);
  if (existing) return toInvoice(existing);

  const result = await db.run(
    "INSERT INTO invoices (appointment_id, patient_id, amount) VALUES (?, ?, ?)",
    [appointment_id, patient_id, amount]
  );
  const invoice = toInvoice(await db.get("SELECT * FROM invoices WHERE id = ?", [result.lastID]));

  await producer.sendJson("invoice.created", {
    type: "INVOICE_CREATED",
    invoice_id: invoice.id,
    appointment_id: invoice.appointment_id,
    patient_id: invoice.patient_id,
    amount: invoice.amount,
    status: invoice.status
  });

  return invoice;
}

async function createInvoice(call, callback) {
  try {
    const { appointment_id, patient_id, amount } = call.request;
    if (!appointment_id || !patient_id || !amount) {
      return callback(grpcError(grpc.status.INVALID_ARGUMENT, "appointment_id, patient_id et amount sont obligatoires"));
    }
    callback(null, await createInvoiceRecord({ appointment_id, patient_id, amount }));
  } catch (error) {
    callback(grpcError(grpc.status.INTERNAL, error.message));
  }
}

async function getInvoice(call, callback) {
  try {
    const invoice = await db.get("SELECT * FROM invoices WHERE id = ?", [call.request.id]);
    if (!invoice) return callback(grpcError(grpc.status.NOT_FOUND, "Facture introuvable"));
    callback(null, toInvoice(invoice));
  } catch (error) {
    callback(grpcError(grpc.status.INTERNAL, error.message));
  }
}

async function listInvoices(call, callback) {
  try {
    const { patient_id } = call.request;
    const rows = patient_id
      ? await db.all("SELECT * FROM invoices WHERE patient_id = ? ORDER BY id DESC", [patient_id])
      : await db.all("SELECT * FROM invoices ORDER BY id DESC");
    callback(null, { invoices: rows.map(toInvoice) });
  } catch (error) {
    callback(grpcError(grpc.status.INTERNAL, error.message));
  }
}

async function markInvoicePaid(call, callback) {
  try {
    const result = await db.run("UPDATE invoices SET status = 'PAID' WHERE id = ?", [call.request.id]);
    if (result.changes === 0) return callback(grpcError(grpc.status.NOT_FOUND, "Facture introuvable"));
    callback(null, toInvoice(await db.get("SELECT * FROM invoices WHERE id = ?", [call.request.id])));
  } catch (error) {
    callback(grpcError(grpc.status.INTERNAL, error.message));
  }
}

async function main() {
  await initDb();
  producer = await createProducer();

  startConsumer("billing-service", ["appointment.created"], async (topic, event) => {
    if (event.type === "APPOINTMENT_CREATED") {
      await createInvoiceRecord({
        appointment_id: event.appointment_id,
        patient_id: event.patient_id,
        amount: defaultAmountBySpecialty(event.specialty)
      });
      console.log("Facture générée depuis Kafka", event.appointment_id);
    }
  }).catch((error) => {
    console.error("Erreur consommateur Kafka billing-service", error);
  });

  const server = new grpc.Server();
  server.addService(proto.BillingService.service, {
    CreateInvoice: createInvoice,
    GetInvoice: getInvoice,
    ListInvoices: listInvoices,
    MarkInvoicePaid: markInvoicePaid
  });

  const url = process.env.BILLING_GRPC_URL || "0.0.0.0:50053";
  server.bindAsync(url, grpc.ServerCredentials.createInsecure(), () => {
    console.log(`billing-service gRPC sur ${url}`);
    server.start();
  });
}

main().catch((error) => {
  console.error("Erreur billing-service", error);
  process.exit(1);
});
