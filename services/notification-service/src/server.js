const { grpc, loadProto, grpcError } = require("../../../src/common/grpc");
const { openDatabase } = require("../../../src/common/sqlite");
const { startConsumer } = require("../../../src/common/kafka");

const proto = loadProto("notification.proto");
const db = openDatabase(process.env.NOTIFICATION_DB || "./data/notifications.sqlite");

async function initDb() {
  await db.run(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      message TEXT NOT NULL,
      read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

function toNotification(row) {
  return {
    id: row.id,
    patient_id: row.patient_id,
    type: row.type,
    message: row.message,
    read: Boolean(row.read),
    created_at: row.created_at
  };
}

async function insertNotification({ patient_id, type, message }) {
  const result = await db.run(
    "INSERT INTO notifications (patient_id, type, message) VALUES (?, ?, ?)",
    [patient_id, type, message]
  );
  return toNotification(await db.get("SELECT * FROM notifications WHERE id = ?", [result.lastID]));
}

async function createNotification(call, callback) {
  try {
    const { patient_id, type, message } = call.request;
    if (!patient_id || !type || !message) {
      return callback(grpcError(grpc.status.INVALID_ARGUMENT, "patient_id, type et message sont obligatoires"));
    }
    callback(null, await insertNotification({ patient_id, type, message }));
  } catch (error) {
    callback(grpcError(grpc.status.INTERNAL, error.message));
  }
}

async function listNotifications(call, callback) {
  try {
    const { patient_id } = call.request;
    const rows = patient_id
      ? await db.all("SELECT * FROM notifications WHERE patient_id = ? ORDER BY id DESC", [patient_id])
      : await db.all("SELECT * FROM notifications ORDER BY id DESC");
    callback(null, { notifications: rows.map(toNotification) });
  } catch (error) {
    callback(grpcError(grpc.status.INTERNAL, error.message));
  }
}

async function markNotificationRead(call, callback) {
  try {
    const result = await db.run("UPDATE notifications SET read = 1 WHERE id = ?", [call.request.id]);
    if (result.changes === 0) return callback(grpcError(grpc.status.NOT_FOUND, "Notification introuvable"));
    callback(null, toNotification(await db.get("SELECT * FROM notifications WHERE id = ?", [call.request.id])));
  } catch (error) {
    callback(grpcError(grpc.status.INTERNAL, error.message));
  }
}

async function main() {
  await initDb();

  startConsumer("notification-service", ["appointment.created", "invoice.created"], async (topic, event) => {
    if (event.type === "APPOINTMENT_CREATED") {
      await insertNotification({
        patient_id: event.patient_id,
        type: "APPOINTMENT",
        message: `Rendez-vous planifié avec ${event.doctor_name} le ${event.scheduled_at}`
      });
    }
    if (event.type === "INVOICE_CREATED") {
      await insertNotification({
        patient_id: event.patient_id,
        type: "BILLING",
        message: `Facture ${event.invoice_id} générée: ${event.amount} TND`
      });
    }
    console.log("Notification générée depuis Kafka", topic, event.type);
  }).catch((error) => {
    console.error("Erreur consommateur Kafka notification-service", error);
  });

  const server = new grpc.Server();
  server.addService(proto.NotificationService.service, {
    CreateNotification: createNotification,
    ListNotifications: listNotifications,
    MarkNotificationRead: markNotificationRead
  });

  const url = process.env.NOTIFICATION_GRPC_URL || "0.0.0.0:50054";
  server.bindAsync(url, grpc.ServerCredentials.createInsecure(), () => {
    console.log(`notification-service gRPC sur ${url}`);
    server.start();
  });
}

main().catch((error) => {
  console.error("Erreur notification-service", error);
  process.exit(1);
});
