const { grpc, loadProto, grpcError } = require("../../../src/common/grpc");
const { openDatabase } = require("../../../src/common/sqlite");
const { createProducer } = require("../../../src/common/kafka");

const proto = loadProto("appointment.proto");
const db = openDatabase(process.env.APPOINTMENT_DB || "./data/appointments.sqlite");
let producer;

async function initDb() {
  await db.run(`
    CREATE TABLE IF NOT EXISTS appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      doctor_name TEXT NOT NULL,
      specialty TEXT NOT NULL,
      scheduled_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'SCHEDULED',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

function toAppointment(row) {
  return {
    id: row.id,
    patient_id: row.patient_id,
    doctor_name: row.doctor_name,
    specialty: row.specialty,
    scheduled_at: row.scheduled_at,
    status: row.status,
    created_at: row.created_at
  };
}

async function createAppointment(call, callback) {
  try {
    const { patient_id, doctor_name, specialty, scheduled_at } = call.request;
    if (!patient_id || !doctor_name || !specialty || !scheduled_at) {
      return callback(grpcError(grpc.status.INVALID_ARGUMENT, "patient_id, doctor_name, specialty et scheduled_at sont obligatoires"));
    }

    const result = await db.run(
      "INSERT INTO appointments (patient_id, doctor_name, specialty, scheduled_at) VALUES (?, ?, ?, ?)",
      [patient_id, doctor_name, specialty, scheduled_at]
    );
    const appointment = toAppointment(await db.get("SELECT * FROM appointments WHERE id = ?", [result.lastID]));

    await producer.sendJson("appointment.created", {
      type: "APPOINTMENT_CREATED",
      appointment_id: appointment.id,
      patient_id: appointment.patient_id,
      doctor_name: appointment.doctor_name,
      specialty: appointment.specialty,
      scheduled_at: appointment.scheduled_at
    });

    callback(null, appointment);
  } catch (error) {
    callback(grpcError(grpc.status.INTERNAL, error.message));
  }
}

async function getAppointment(call, callback) {
  try {
    const appointment = await db.get("SELECT * FROM appointments WHERE id = ?", [call.request.id]);
    if (!appointment) return callback(grpcError(grpc.status.NOT_FOUND, "Rendez-vous introuvable"));
    callback(null, toAppointment(appointment));
  } catch (error) {
    callback(grpcError(grpc.status.INTERNAL, error.message));
  }
}

async function listAppointments(call, callback) {
  try {
    const { patient_id } = call.request;
    const rows = patient_id
      ? await db.all("SELECT * FROM appointments WHERE patient_id = ? ORDER BY id DESC", [patient_id])
      : await db.all("SELECT * FROM appointments ORDER BY id DESC");
    callback(null, { appointments: rows.map(toAppointment) });
  } catch (error) {
    callback(grpcError(grpc.status.INTERNAL, error.message));
  }
}

async function updateAppointmentStatus(call, callback) {
  try {
    const allowed = ["SCHEDULED", "CONFIRMED", "CANCELLED", "DONE"];
    const { id, status } = call.request;
    if (!allowed.includes(status)) {
      return callback(grpcError(grpc.status.INVALID_ARGUMENT, `Statut invalide: ${status}`));
    }
    const result = await db.run("UPDATE appointments SET status = ? WHERE id = ?", [status, id]);
    if (result.changes === 0) return callback(grpcError(grpc.status.NOT_FOUND, "Rendez-vous introuvable"));
    const appointment = toAppointment(await db.get("SELECT * FROM appointments WHERE id = ?", [id]));
    callback(null, appointment);
  } catch (error) {
    callback(grpcError(grpc.status.INTERNAL, error.message));
  }
}

async function deleteAppointment(call, callback) {
  try {
    const result = await db.run("DELETE FROM appointments WHERE id = ?", [call.request.id]);
    callback(null, {
      success: result.changes > 0,
      message: result.changes > 0 ? "Rendez-vous supprimé" : "Rendez-vous introuvable"
    });
  } catch (error) {
    callback(grpcError(grpc.status.INTERNAL, error.message));
  }
}

async function main() {
  await initDb();
  producer = await createProducer();

  const server = new grpc.Server();
  server.addService(proto.AppointmentService.service, {
    CreateAppointment: createAppointment,
    GetAppointment: getAppointment,
    ListAppointments: listAppointments,
    UpdateAppointmentStatus: updateAppointmentStatus,
    DeleteAppointment: deleteAppointment
  });

  const url = process.env.APPOINTMENT_GRPC_URL || "0.0.0.0:50052";
  server.bindAsync(url, grpc.ServerCredentials.createInsecure(), () => {
    console.log(`appointment-service gRPC sur ${url}`);
    server.start();
  });
}

main().catch((error) => {
  console.error("Erreur appointment-service", error);
  process.exit(1);
});
