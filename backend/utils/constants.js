// Allowed values shared by the models and the validators. They mirror the frontend.
module.exports = {
  ROLES: ["user", "admin"],
  PACKAGE_GROUPS: ["detailed", "reference", "weekly-group"],
  HOTEL_REGIONS: ["hunza", "skardu", "gilgit", "fairy", "naran", "swat", "neelum", "murree"],
  VERIFICATION: ["verified", "partial", "unverified"],
  ACCOMMODATION: ["hotel", "transport", "own", "help"],
  TRAVELER_CATEGORIES: ["individual", "couple"],
  INQUIRY_TYPES: ["tour", "hotel"],
  INQUIRY_STATUSES: ["Pending", "Under Review", "Responded", "Accepted", "Rejected", "Cancelled"],
  MESSAGE_STATUSES: ["New", "Read", "Responded"],
  WEEKDAYS: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
  MAX_TRAVELERS: 40,
  UNAVAILABLE: "unavailable" // the frontend's marker for "not supplied"; stored as null
};
