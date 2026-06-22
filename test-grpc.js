const { grpc, loadProto, promisifyClient } = require("./src/common/grpc");

// Set up addresses (use environment variables or defaults)
const PATIENT_GRPC_URL = process.env.PATIENT_GRPC_URL || "localhost:50051";
const APPOINTMENT_GRPC_URL = process.env.APPOINTMENT_GRPC_URL || "localhost:50052";
const BILLING_GRPC_URL = process.env.BILLING_GRPC_URL || "localhost:50053";
const NOTIFICATION_GRPC_URL = process.env.NOTIFICATION_GRPC_URL || "localhost:50054";

const credentials = grpc.credentials.createInsecure();

// Helper for colored console logs
const colors = {
  reset: "\x1b[0m",
  bright: "\x1b[1m",
  green: "\x1b[32m",
  red: "\x1b[31m",
  cyan: "\x1b[36m",
  yellow: "\x1b[33m"
};

async function testPatientsService() {
  console.log(`\n${colors.bright}Testing Patient Service (gRPC @ ${PATIENT_GRPC_URL})...${colors.reset}`);
  const patientProto = loadProto("patient.proto");
  const client = new patientProto.PatientService(PATIENT_GRPC_URL, credentials);
  
  try {
    // 1. List current patients
    const listResult = await promisifyClient(client, "ListPatients", {});
    console.log(`${colors.green}✔ ListPatients call succeeded!${colors.reset} (Found ${listResult.patients ? listResult.patients.length : 0} patients)`);

    // 2. Create a test patient
    console.log("Calling CreatePatient with test data...");
    const createResult = await promisifyClient(client, "CreatePatient", {
      full_name: "Test gRPC User",
      email: "test.grpc@example.com",
      phone: "99999999"
    });
    console.log(`${colors.green}✔ CreatePatient call succeeded!${colors.reset} (ID: ${createResult.id}, Name: ${createResult.full_name})`);

    // 3. Get the created patient by ID
    const getResult = await promisifyClient(client, "GetPatient", { id: createResult.id });
    console.log(`${colors.green}✔ GetPatient call succeeded!${colors.reset} (Name: ${getResult.full_name}, Email: ${getResult.email})`);

    // 4. Delete the test patient (cleanup)
    const deleteResult = await promisifyClient(client, "DeletePatient", { id: createResult.id });
    console.log(`${colors.green}✔ DeletePatient call succeeded!${colors.reset} (${deleteResult.message})`);
    
    return true;
  } catch (error) {
    console.error(`${colors.red}✘ Patient Service test failed:${colors.reset}`, error.message || error);
    return false;
  } finally {
    client.close();
  }
}

async function testAppointmentsService() {
  console.log(`\n${colors.bright}Testing Appointment Service (gRPC @ ${APPOINTMENT_GRPC_URL})...${colors.reset}`);
  const appointmentProto = loadProto("appointment.proto");
  const client = new appointmentProto.AppointmentService(APPOINTMENT_GRPC_URL, credentials);
  
  try {
    // Call ListAppointments for patient_id: 0 (lists all appointments or empty list)
    const listResult = await promisifyClient(client, "ListAppointments", { patient_id: 0 });
    console.log(`${colors.green}✔ ListAppointments call succeeded!${colors.reset} (Found ${listResult.appointments ? listResult.appointments.length : 0} appointments)`);
    return true;
  } catch (error) {
    console.error(`${colors.red}✘ Appointment Service test failed:${colors.reset}`, error.message || error);
    return false;
  } finally {
    client.close();
  }
}

async function testBillingService() {
  console.log(`\n${colors.bright}Testing Billing Service (gRPC @ ${BILLING_GRPC_URL})...${colors.reset}`);
  const billingProto = loadProto("billing.proto");
  const client = new billingProto.BillingService(BILLING_GRPC_URL, credentials);
  
  try {
    // Call ListInvoices for patient_id: 0
    const listResult = await promisifyClient(client, "ListInvoices", { patient_id: 0 });
    console.log(`${colors.green}✔ ListInvoices call succeeded!${colors.reset} (Found ${listResult.invoices ? listResult.invoices.length : 0} invoices)`);
    return true;
  } catch (error) {
    console.error(`${colors.red}✘ Billing Service test failed:${colors.reset}`, error.message || error);
    return false;
  } finally {
    client.close();
  }
}

async function testNotificationsService() {
  console.log(`\n${colors.bright}Testing Notification Service (gRPC @ ${NOTIFICATION_GRPC_URL})...${colors.reset}`);
  const notificationProto = loadProto("notification.proto");
  const client = new notificationProto.NotificationService(NOTIFICATION_GRPC_URL, credentials);
  
  try {
    // Call ListNotifications for patient_id: 0
    const listResult = await promisifyClient(client, "ListNotifications", { patient_id: 0 });
    console.log(`${colors.green}✔ ListNotifications call succeeded!${colors.reset} (Found ${listResult.notifications ? listResult.notifications.length : 0} notifications)`);
    return true;
  } catch (error) {
    console.error(`${colors.red}✘ Notification Service test failed:${colors.reset}`, error.message || error);
    return false;
  } finally {
    client.close();
  }
}

async function runAllTests() {
  console.log(`${colors.bright}${colors.cyan}=== SOA Clinic Microservices gRPC Test Runner ===${colors.reset}`);
  
  const results = {
    patients: await testPatientsService(),
    appointments: await testAppointmentsService(),
    billing: await testBillingService(),
    notifications: await testNotificationsService()
  };

  console.log(`\n${colors.bright}${colors.cyan}================ TEST SUMMARY ================${colors.reset}`);
  
  const printSummary = (serviceName, success) => {
    const status = success 
      ? `${colors.green}ONLINE (OK)${colors.reset}` 
      : `${colors.red}OFFLINE / ERROR (FAILED)${colors.reset}`;
    console.log(`- ${serviceName.padEnd(20)} : ${status}`);
  };

  printSummary("Patient Service", results.patients);
  printSummary("Appointment Service", results.appointments);
  printSummary("Billing Service", results.billing);
  printSummary("Notification Service", results.notifications);
  
  console.log(`${colors.bright}${colors.cyan}==============================================${colors.reset}\n`);
}

runAllTests();
