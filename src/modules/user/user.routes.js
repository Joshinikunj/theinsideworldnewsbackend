 

const express = require("express");
const createBaseRoutes = require("../../core/BaseRoute");
const controller = require("./user.controller");
const validation = require("./user.validation");

const router = express.Router();

// Custom routes first

router.get("/search-by-email", controller.findByEmail);
router.use("/", createBaseRoutes(controller, validation));

module.exports = router;

 