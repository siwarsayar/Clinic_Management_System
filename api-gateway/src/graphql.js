const clients = require("./grpcClients");

const typeDefs = `#graphql
  type Patient {
    id: Int!
    full_name: String!
    email: String!
    phone: String!
    created_at: String!
    appointments: [Appointment!]!
    invoices: [Invoice!]!
    notifications: [Notification!]!
  }

  type Appointment {
    id: Int!
    patient_id: Int!
    doctor_name: String!
    specialty: String!
    scheduled_at: String!
    status: String!
    created_at: String!
  }

  type Invoice {
    id: Int!
    appointment_id: Int!
    patient_id: Int!
    amount: Float!
    status: String!
    created_at: String!
  }

  type Notification {
    id: Int!
    patient_id: Int!
    type: String!
    message: String!
    read: Boolean!
    created_at: String!
  }

  type Query {
    patients: [Patient!]!
    patient(id: Int!): Patient
    appointments(patient_id: Int): [Appointment!]!
    invoices(patient_id: Int): [Invoice!]!
    notifications(patient_id: Int): [Notification!]!
  }

  type Mutation {
    createPatient(full_name: String!, email: String!, phone: String!): Patient!
    createAppointment(patient_id: Int!, doctor_name: String!, specialty: String!, scheduled_at: String!): Appointment!
    updateAppointmentStatus(id: Int!, status: String!): Appointment!
    markInvoicePaid(id: Int!): Invoice!
    markNotificationRead(id: Int!): Notification!
  }
`;

const resolvers = {
  Query: {
    patients: async () => (await clients.patients.list()).patients,
    patient: async (_, { id }) => clients.patients.get({ id }),
    appointments: async (_, { patient_id = 0 }) => (await clients.appointments.list({ patient_id })).appointments,
    invoices: async (_, { patient_id = 0 }) => (await clients.billing.list({ patient_id })).invoices,
    notifications: async (_, { patient_id = 0 }) => (await clients.notifications.list({ patient_id })).notifications
  },
  Mutation: {
    createPatient: async (_, input) => clients.patients.create(input),
    createAppointment: async (_, input) => clients.appointments.create(input),
    updateAppointmentStatus: async (_, input) => clients.appointments.updateStatus(input),
    markInvoicePaid: async (_, { id }) => clients.billing.markPaid({ id }),
    markNotificationRead: async (_, { id }) => clients.notifications.markRead({ id })
  },
  Patient: {
    appointments: async (patient) => (await clients.appointments.list({ patient_id: patient.id })).appointments,
    invoices: async (patient) => (await clients.billing.list({ patient_id: patient.id })).invoices,
    notifications: async (patient) => (await clients.notifications.list({ patient_id: patient.id })).notifications
  }
};

module.exports = { typeDefs, resolvers };
