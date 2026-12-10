const express = require("express");
const router = express.Router();
const { requireAdmin } = require("../middleware/auth");
const { wrapControllerAsync } = require("../utils/asyncHandler");
const { validateBody, validateIdParams } = require("../middleware/validate");
const { addVehicleSchema } = require("../validators/vehicle");
const { parsePhoto } = require("../services/vehiclePhotos");
const {
  updateReservationSchema,
  adminNotesSchema,
} = require("../validators/admin/reservation");
const { sendTripLogSchema } = require("../validators/admin/report");
const adminDashboardController = wrapControllerAsync(require("../controllers/admin/dashboard"));
const adminReservationController = wrapControllerAsync(require("../controllers/admin/reservation"));
const adminIssueController = wrapControllerAsync(require("../controllers/admin/issue"));
const adminVehicleController = wrapControllerAsync(require("../controllers/admin/vehicle"));
const adminDriverController = wrapControllerAsync(require("../controllers/admin/driver"));
const adminReportController = wrapControllerAsync(require("../controllers/admin/report"));
const adminMileageLogController = wrapControllerAsync(require("../controllers/admin/mileageLog"));
const adminTripController = wrapControllerAsync(require("../controllers/admin/trip"));
const adminAccountRequestController = wrapControllerAsync(require("../controllers/admin/accountRequest"));

validateIdParams(router, ["id", "issueId", "vehicleId"]);

router.get("/", requireAdmin, (req, res) => res.redirect("/admin/dashboard"));
router.get("/dashboard", requireAdmin, adminDashboardController.index);

// Log a trip that happened without a booking.
router.get("/trips/new", requireAdmin, adminTripController.newForm);
router.post("/trips", requireAdmin, adminTripController.create);

router.get("/vehicles", requireAdmin, adminVehicleController.index);
router.get("/vehicles/more", requireAdmin, adminVehicleController.more);
router.get("/vehicles/add", requireAdmin, adminVehicleController.getAddVehicle);
router.post(
  "/vehicles/add",
  requireAdmin,
  parsePhoto,
  validateBody(addVehicleSchema, { redirect: "/admin/vehicles/add" }),
  adminVehicleController.postAddVehicle,
);
router.get("/vehicles/:id", requireAdmin, adminVehicleController.show);
router.put("/vehicles/:id", requireAdmin, adminVehicleController.update);
router.post("/vehicles/:id/photo", requireAdmin, parsePhoto, adminVehicleController.updatePhoto);
router.post(
  "/vehicles/:id/keycafe-key",
  requireAdmin,
  adminVehicleController.createKeyCafeKey,
);
router.post(
  "/vehicles/:id/keycafe-key/reset",
  requireAdmin,
  adminVehicleController.resetKeyCafeKey,
);
router.get(
  "/vehicles/:id/reservations/more",
  requireAdmin,
  adminVehicleController.moreReservations,
);
router.get(
  "/vehicles/:id/mileage-log",
  requireAdmin,
  adminMileageLogController.show,
);
router.post(
  "/vehicles/:id/issues",
  requireAdmin,
  adminVehicleController.addIssue,
);
router.post(
  "/vehicles/:id/issues/:issueId/resolve",
  requireAdmin,
  adminVehicleController.resolveIssue,
);

router.get("/account-requests", requireAdmin, adminAccountRequestController.index);
router.post(
  "/account-requests/:id/approve",
  requireAdmin,
  adminAccountRequestController.approve,
);
router.post(
  "/account-requests/:id/decline",
  requireAdmin,
  adminAccountRequestController.decline,
);

router.get("/drivers", requireAdmin, adminDriverController.index);
router.get("/drivers/more", requireAdmin, adminDriverController.more);
router.get("/drivers/:id", requireAdmin, adminDriverController.show);
router.get(
  "/drivers/:id/reservations/more",
  requireAdmin,
  adminDriverController.moreReservations,
);

router.get("/reports", requireAdmin, adminReportController.index);
router.get("/reports/more", requireAdmin, adminReportController.more);
router.get("/reports/trips/more", requireAdmin, adminReportController.moreTrips);
router.get("/reports/monthly", requireAdmin, adminReportController.monthly);
router.post(
  "/reports/trips/send",
  requireAdmin,
  validateBody(sendTripLogSchema, { redirect: "/admin/reports" }),
  adminReportController.sendTripLog,
);

router.get("/issues", requireAdmin, adminIssueController.index);
router.get("/issues/more", requireAdmin, adminIssueController.more);
router.post(
  "/issues/:vehicleId/:issueId/review",
  requireAdmin,
  adminIssueController.markReviewed,
);
router.post(
  "/issues/:vehicleId/:issueId/dismiss",
  requireAdmin,
  adminIssueController.dismiss,
);

router.get(
  "/reservations",
  requireAdmin,
  adminReservationController.listReservations,
);
router.get(
  "/reservations/more",
  requireAdmin,
  adminReservationController.moreReservations,
);
router.get(
  "/reservations/history",
  requireAdmin,
  adminReservationController.pastReservations,
);
router.get(
  "/reservations/history/more",
  requireAdmin,
  adminReservationController.moreHistory,
);
router.get(
  "/reservations/:id/edit",
  requireAdmin,
  adminReservationController.editReservation,
);
router.get(
  "/reservations/:id",
  requireAdmin,
  adminReservationController.showReservation,
);
router.put(
  "/reservations/:id",
  requireAdmin,
  validateBody(updateReservationSchema, {
    redirect: (req) => `/admin/reservations/${req.params.id}/edit`,
  }),
  adminReservationController.updateReservation,
);
router.post(
  "/reservations/:id/approve",
  requireAdmin,
  adminReservationController.approveReservation,
);
router.post(
  "/reservations/:id/deny",
  requireAdmin,
  validateBody(adminNotesSchema, {
    redirect: (req) =>
      req.body.returnTo === "detail"
        ? `/admin/reservations/${req.params.id}`
        : "/admin/reservations",
  }),
  adminReservationController.denyReservation,
);
router.post(
  "/reservations/:id/cancel",
  requireAdmin,
  adminReservationController.cancelReservation,
);
router.delete(
  "/reservations/:id",
  requireAdmin,
  adminReservationController.deleteReservation,
);

module.exports = router;
