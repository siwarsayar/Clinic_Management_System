const express = require("express");
const clients = require("./grpcClients");

const router = express.Router();

function grpcStatusToHttp(code) {
  const map = {
    3: 400,
    5: 404,
    6: 409,
    14: 503
  };
  return map[code] || 500;
}

function handleGrpc(res, action) {
  action()
    .then((data) => res.json(data))
    .catch((error) => {
      res.status(grpcStatusToHttp(error.code)).json({
        error: error.details || error.message || "Erreur interne"
      });
    });
}

router.get("/health", (req, res) => {
  res.json({ status: "UP", gateway: "REST + GraphQL", grpc: "enabled" });
});

router.post("/patients", (req, res) => handleGrpc(res, () => clients.patients.create(req.body)));
router.get("/patients", (req, res) => handleGrpc(res, () => clients.patients.list()));
router.get("/patients/:id", (req, res) => handleGrpc(res, () => clients.patients.get({ id: Number(req.params.id) })));
router.put("/patients/:id", (req, res) => handleGrpc(res, () => clients.patients.update({ id: Number(req.params.id), ...req.body })));
router.delete("/patients/:id", (req, res) => handleGrpc(res, () => clients.patients.delete({ id: Number(req.params.id) })));

router.post("/appointments", (req, res) => handleGrpc(res, () => clients.appointments.create(req.body)));
router.get("/appointments", (req, res) => {
  const patientId = Number(req.query.patient_id || 0);
  handleGrpc(res, () => clients.appointments.list({ patient_id: patientId }));
});
router.get("/appointments/:id", (req, res) => handleGrpc(res, () => clients.appointments.get({ id: Number(req.params.id) })));
router.patch("/appointments/:id/status", (req, res) => {
  handleGrpc(res, () => clients.appointments.updateStatus({ id: Number(req.params.id), status: req.body.status }));
});
router.delete("/appointments/:id", (req, res) => handleGrpc(res, () => clients.appointments.delete({ id: Number(req.params.id) })));

router.post("/invoices", (req, res) => handleGrpc(res, () => clients.billing.create(req.body)));
router.get("/invoices", (req, res) => {
  const patientId = Number(req.query.patient_id || 0);
  handleGrpc(res, () => clients.billing.list({ patient_id: patientId }));
});
router.get("/invoices/:id", (req, res) => handleGrpc(res, () => clients.billing.get({ id: Number(req.params.id) })));
router.patch("/invoices/:id/pay", (req, res) => handleGrpc(res, () => clients.billing.markPaid({ id: Number(req.params.id) })));

router.post("/notifications", (req, res) => handleGrpc(res, () => clients.notifications.create(req.body)));
router.get("/notifications", (req, res) => {
  const patientId = Number(req.query.patient_id || 0);
  handleGrpc(res, () => clients.notifications.list({ patient_id: patientId }));
});
router.patch("/notifications/:id/read", (req, res) => {
  handleGrpc(res, () => clients.notifications.markRead({ id: Number(req.params.id) }));
});

module.exports = router;
