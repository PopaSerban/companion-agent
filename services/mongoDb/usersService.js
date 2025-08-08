// services/mongoDb/usersService.js
// Thin shim to expose user-related helpers from models in the services namespace

const { getUserCollection, buildUser, USER_ROLES } = require('../../models/User');

module.exports = { getUserCollection, buildUser, USER_ROLES };
