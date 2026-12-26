/* ==========================================================================
   BEYOND TRAVELS - configuration
   Edit this file to set verified contact details and promotions.
   Nothing here is invented: empty strings mean "not configured yet".
   ========================================================================== */
window.BT = window.BT || {};

BT.config = {
  brandName: "BEYOND TRAVELS",

  /* Fill in VERIFIED details only. Leave "" to hide the related action.
     whatsapp: digits only with country code, e.g. "923001234567"           */
  contact: {
    email: "",
    phone: "",
    whatsapp: "",
    businessHours: "",
    address: "",
    social: { facebook: "", instagram: "", youtube: "", tiktok: "" }
  },

  pickupLocations: ["Lahore", "Gujranwala", "Sialkot", "Islamabad", "Faisalabad"],
  pickupNote:
    "Travelers from Karachi and Multan may be able to join from Lahore or Islamabad, subject to the operator's arrangements.",

  /* Departure cities offered in forms. */
  departureCities: [
    "Lahore", "Islamabad", "Gujranwala", "Sialkot", "Faisalabad",
    "Karachi (join from Lahore/Islamabad)", "Multan (join from Lahore/Islamabad)", "Other"
  ],

  maxTravelers: 40,

  /* Address of the backend API. Keep "/api" when the backend serves this site.
     No secrets belong in this file. */
  apiBase: "/api"
};

/* --------------------------------------------------------------------------
   PROMOTIONS
   A discount is applied ONLY when:  active === true  AND  today is within
   startDate..endDate (if set)  AND  the package id is in eligiblePackageIds.
   It ships switched OFF because no real offer was supplied. To run the
   "Northern Pakistan Adventure Specials" 10% offer, set active: true and list
   the package ids that really qualify.
   With the backend, these values only fill the database on the first
   `npm run seed`. Afterwards edit promotions through the admin API.
   -------------------------------------------------------------------------- */
BT.promotions = [
  {
    id: "northern-adventure-10",
    title: "Northern Pakistan Adventure Specials",
    percentage: 10,
    eligiblePackageIds: [],   // e.g. ["skardu-explorer", "hunza-khunjerab-5d"]
    startDate: null,          // "2026-11-01" or null
    endDate: null,            // "2026-12-31" or null
    active: false
  }
];
