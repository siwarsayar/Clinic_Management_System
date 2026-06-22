const { grpc, loadProto, grpcError } = require("../../../src/common/grpc");
const { openDatabase } = require("../../../src/common/sqlite");

const proto = loadProto("patient.proto");
const db = openDatabase(process.env.PATIENT_DB || "./data/patients.sqlite");

async function initDb() {
  await db.run(`
    CREATE TABLE IF NOT EXISTS patients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

function toPatient(row) {
  return {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    phone: row.phone,
    created_at: row.created_at
  };
}

async function createPatient(call, callback) {
  try {
    const { full_name, email, phone } = call.request;
    if (!full_name || !email || !phone) {
      return callback(grpcError(grpc.status.INVALID_ARGUMENT, "full_name, email et phone sont obligatoires"));
    }
    const result = await db.run(
      "INSERT INTO patients (full_name, email, phone) VALUES (?, ?, ?)",
      [full_name, email, phone]
    );
    const patient = await db.get("SELECT * FROM patients WHERE id = ?", [result.lastID]);
    callback(null, toPatient(patient));
  } catch (error) {
    if (error.message.includes("UNIQUE constraint failed")) {
      callback(grpcError(grpc.status.ALREADY_EXISTS, "Un patient avec cet email existe déjà"));
    } else {
      callback(grpcError(grpc.status.INTERNAL, error.message));
    }
  }
}

async function getPatient(call, callback) {
  try {
    const patient = await db.get("SELECT * FROM patients WHERE id = ?", [call.request.id]);
    if (!patient) return callback(grpcError(grpc.status.NOT_FOUND, "Patient introuvable"));
    callback(null, toPatient(patient));
  } catch (error) {
    callback(grpcError(grpc.status.INTERNAL, error.message));
  }
}

async function listPatients(call, callback) {
  try {
    const patients = await db.all("SELECT * FROM patients ORDER BY id DESC");
    callback(null, { patients: patients.map(toPatient) });
  } catch (error) {
    callback(grpcError(grpc.status.INTERNAL, error.message));
  }
}

async function updatePatient(call, callback) {
  try {
    const { id, full_name, email, phone } = call.request;
    const existing = await db.get("SELECT * FROM patients WHERE id = ?", [id]);
    if (!existing) return callback(grpcError(grpc.status.NOT_FOUND, "Patient introuvable"));

    await db.run(
      "UPDATE patients SET full_name = ?, email = ?, phone = ? WHERE id = ?",
      [full_name || existing.full_name, email || existing.email, phone || existing.phone, id]
    );
    const patient = await db.get("SELECT * FROM patients WHERE id = ?", [id]);
    callback(null, toPatient(patient));
  } catch (error) {
    callback(grpcError(grpc.status.INTERNAL, error.message));
  }
}

async function deletePatient(call, callback) {
  try {
    const result = await db.run("DELETE FROM patients WHERE id = ?", [call.request.id]);
    callback(null, {
      success: result.changes > 0,
      message: result.changes > 0 ? "Patient supprimé" : "Patient introuvable"
    });
  } catch (error) {
    callback(grpcError(grpc.status.INTERNAL, error.message));
  }
}

async function main() {
  await initDb();
  const server = new grpc.Server();
  server.addService(proto.PatientService.service, {
    CreatePatient: createPatient,
    GetPatient: getPatient,
    ListPatients: listPatients,
    UpdatePatient: updatePatient,
    DeletePatient: deletePatient
  });

  const url = process.env.PATIENT_GRPC_URL || "0.0.0.0:50051";
  server.bindAsync(url, grpc.ServerCredentials.createInsecure(), () => {
    console.log(`patient-service gRPC sur ${url}`);
    server.start();
  });
}

main().catch((error) => {
  console.error("Erreur patient-service", error);
  process.exit(1);
});
