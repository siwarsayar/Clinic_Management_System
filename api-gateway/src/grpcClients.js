const { grpc, loadProto, promisifyClient } = require("../../src/common/grpc");

const credentials = grpc.credentials.createInsecure();

const patientProto = loadProto("patient.proto");
const appointmentProto = loadProto("appointment.proto");
const billingProto = loadProto("billing.proto");
const notificationProto = loadProto("notification.proto");

const patients = new patientProto.PatientService(
  process.env.PATIENT_GRPC_URL || "localhost:50051",
  credentials
);
const appointments = new appointmentProto.AppointmentService(
  process.env.APPOINTMENT_GRPC_URL || "localhost:50052",
  credentials
);
const billing = new billingProto.BillingService(
  process.env.BILLING_GRPC_URL || "localhost:50053",
  credentials
);
const notifications = new notificationProto.NotificationService(
  process.env.NOTIFICATION_GRPC_URL || "localhost:50054",
  credentials
);

module.exports = {
  patients: {
    create: (payload) => promisifyClient(patients, "CreatePatient", payload),
    get: (payload) => promisifyClient(patients, "GetPatient", payload),
    list: () => promisifyClient(patients, "ListPatients", {}),
    update: (payload) => promisifyClient(patients, "UpdatePatient", payload),
    delete: (payload) => promisifyClient(patients, "DeletePatient", payload)
  },
  appointments: {
    create: (payload) => promisifyClient(appointments, "CreateAppointment", payload),
    get: (payload) => promisifyClient(appointments, "GetAppointment", payload),
    list: (payload) => promisifyClient(appointments, "ListAppointments", payload),
    updateStatus: (payload) => promisifyClient(appointments, "UpdateAppointmentStatus", payload),
    delete: (payload) => promisifyClient(appointments, "DeleteAppointment", payload)
  },
  billing: {
    create: (payload) => promisifyClient(billing, "CreateInvoice", payload),
    get: (payload) => promisifyClient(billing, "GetInvoice", payload),
    list: (payload) => promisifyClient(billing, "ListInvoices", payload),
    markPaid: (payload) => promisifyClient(billing, "MarkInvoicePaid", payload)
  },
  notifications: {
    create: (payload) => promisifyClient(notifications, "CreateNotification", payload),
    list: (payload) => promisifyClient(notifications, "ListNotifications", payload),
    markRead: (payload) => promisifyClient(notifications, "MarkNotificationRead", payload)
  }
};
