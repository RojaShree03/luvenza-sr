const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");

const {
    createDesignComponent,
    getDesignComponents
} = require("../controllers/designComponentController");

router.get("/", authMiddleware, authorizeRoles("admin", "customer"), getDesignComponents);
router.post("/", authMiddleware, authorizeRoles("admin"), createDesignComponent);

module.exports = router;
