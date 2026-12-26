/* ==========================================================================
   BEYOND TRAVELS - data (single source of truth)
   Packages, destinations and hotels live here. Every price, schedule and
   inclusion below was supplied in the project brief. Anything not supplied is
   marked with BT.UNAVAILABLE (never 0 or null) and is rendered as
   "Contact for details" / "Request a custom quote".
   ========================================================================== */
window.BT = window.BT || {};
BT.UNAVAILABLE = "unavailable";
const NA = BT.UNAVAILABLE;

/* ---------- Images ----------------------------------------------------------
   Wikimedia Commons file names that were confirmed to exist. Everything else
   falls back to a styled placeholder. To use your own photos, set a path such
   as "assets/images/hunza.jpg" for the key below.
   ------------------------------------------------------------------------- */
BT.commons = (file, width = 1200) =>
  `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=${width}`;

BT.images = {
  hero:            BT.commons("Attabad Lake Hunza Gilgit Baltistan.jpg", 1800),
  hunza:           BT.commons("Attabad Lake Hunza Gilgit Baltistan.jpg"),
  "hunza-passu":   BT.commons("Passu Cones and The Mighty KKH Gojal Hunza Gilgit-Baltistan.jpg"),
  skardu:          BT.commons("SkarduFromFort1175.JPG"),
  "fairy-meadows": BT.commons("Naanga Parbat from Fairy Meadows.jpg"),
  "naran-kaghan":  null,
  "swat-kalam":    null,
  kumrat:          null,
  neelum:          null,
  "arang-kel":     null,
  shogran:         null,
  "astore-minimerg": null,
  "chitral-kalash":  null,
  "murree-galyat":   null
};

/* ---------- Destinations ---------------------------------------------------- */
BT.destinations = [
  { id: "hunza", name: "Hunza Valley", region: "Gilgit-Baltistan", adventure: ["Mountains & Peaks", "Culture & Heritage", "Lakes"],
    description: "A Karakoram valley known for ancient forts, turquoise Attabad Lake and views of snow-capped peaks.",
    attractions: ["Passu Cones", "Attabad Lake", "Hussaini Suspension Bridge", "Altit Fort", "Baltit Fort", "Eagle's Nest", "Rakaposhi Viewpoint", "Karimabad Bazaar"] },
  { id: "skardu", name: "Skardu", region: "Gilgit-Baltistan", adventure: ["Lakes", "Mountains & Peaks", "Valleys & Rivers"],
    description: "Gateway to Baltistan with high-altitude lakes, a cold desert and the Deosai plains.",
    attractions: ["Shangrila Lake", "Katpana (Sarfaranga) Cold Desert", "Upper Kachura Lake", "Sadpara Lake", "Manthokha Waterfall", "Shigar Valley", "Deosai"] },
  { id: "fairy-meadows", name: "Fairy Meadows", region: "Gilgit-Baltistan", adventure: ["Mountains & Peaks", "Forests & Meadows"],
    description: "Alpine meadows facing Nanga Parbat, reached by a jeep track and a trek.",
    attractions: ["Nanga Parbat viewpoint", "Reflection Lake", "Beyal Camp", "Raikot Bridge"] },
  { id: "naran-kaghan", name: "Naran & Kaghan", region: "Khyber Pakhtunkhwa", adventure: ["Lakes", "Valleys & Rivers", "Mountains & Peaks"],
    description: "A green river valley with alpine lakes and the high Babusar Top.",
    attractions: ["Saif-ul-Malook Lake", "Babusar Top", "Lulusar Lake", "Kunhar River"] },
  { id: "swat-kalam", name: "Swat & Kalam", region: "Khyber Pakhtunkhwa", adventure: ["Valleys & Rivers", "Forests & Meadows", "Hill Stations"],
    description: "Forested valleys, river scenery and hill-station stops from Swat up to Kalam and Malam Jabba.",
    attractions: ["Kalam", "Malam Jabba", "Swat River", "Mahodand Lake area"] },
  { id: "kumrat", name: "Kumrat Valley", region: "Khyber Pakhtunkhwa", adventure: ["Forests & Meadows", "Valleys & Rivers", "Lakes"],
    description: "Dense deodar forest, meadows and trails in Upper Dir.",
    attractions: ["Jahaz Banda", "Katora Lake", "Kund Banda", "Kumrat forest"] },
  { id: "neelum", name: "Neelum Valley", region: "Azad Jammu & Kashmir", adventure: ["Valleys & Rivers", "Forests & Meadows"],
    description: "A long river valley with waterfalls, villages and mountain viewpoints.",
    attractions: ["Sharda", "Kel", "Kutton Waterfall", "Neelum River"] },
  { id: "arang-kel", name: "Arang Kel", region: "Azad Jammu & Kashmir", adventure: ["Forests & Meadows", "Mountains & Peaks"],
    description: "A hilltop village above Kel, reached by a trail or cable-chair from the Neelum side.",
    attractions: ["Arang Kel village", "Taobat", "Sharda", "Kel"] },
  { id: "shogran", name: "Shogran & Siri Paye", region: "Khyber Pakhtunkhwa", adventure: ["Forests & Meadows", "Hill Stations", "Mountains & Peaks"],
    description: "A pine-forest plateau with meadow views above the Kaghan approach.",
    attractions: ["Siri Paye", "Shogran plateau", "Paye Meadows"] },
  { id: "astore-minimerg", name: "Astore & Minimerg", region: "Gilgit-Baltistan", adventure: ["Mountains & Peaks", "Lakes", "Forests & Meadows"],
    description: "Remote high-country routes through Astore toward Rama, Minimerg and Rainbow Lake.",
    attractions: ["Rama Lake", "Rama Meadows", "Minimerg", "Rainbow Lake", "Deosai"] },
  { id: "chitral-kalash", name: "Chitral & Kalash Valleys", region: "Khyber Pakhtunkhwa", adventure: ["Culture & Heritage", "Valleys & Rivers", "Mountains & Peaks"],
    description: "Hindu Kush valleys home to the Kalash community and Chitral's historic sites.",
    attractions: ["Bumburet", "Rumbur", "Birir", "Chitral Fort"] },
  { id: "murree-galyat", name: "Murree & Galyat", region: "Punjab / Khyber Pakhtunkhwa", adventure: ["Hill Stations", "Forests & Meadows"],
    description: "Pine-covered hill stations within reach of Islamabad and Lahore.",
    attractions: ["Mukshpuri Top", "Murree Pipeline track", "Umbrella Waterfall", "Murree Mall Road", "Nathia Gali"] }
];

/* ---------- Packages --------------------------------------------------------
   Fields:
     pricePerPerson / couplePrice : number, or NA when not supplied
     accommodationStatus : "included" (supplied) | "unspecified" (not supplied)
     departureSchedule   : [{ city: "Lahore"|"Islamabad"|null, days:[], time:"night"|"morning" }]
                           city null = the source did not name a departure city
   ------------------------------------------------------------------------- */
const dep = (city, days, time) => ({
  city, days, time,
  label: `${days.join(" & ")} ${time}${days.length > 1 ? "s" : ""}`
});

const common = {
  exclusions: [],
  eligibleDiscountId: null,
  transportOnlyPrice: NA,
  pricingStatus: "provided",
  inquiryOnlyForCustomOptions: true
};

BT.packages = [
  /* ---------- Group A: detailed northern tours ---------- */
  { ...common, id: "skardu-explorer", name: "Skardu Explorer", group: "detailed", durationDays: 5,
    destinationIds: ["skardu"], destinations: ["Skardu", "Shigar Valley"],
    description: "A five-day tour focused on the major attractions and scenic beauty of Skardu.",
    attractions: ["Shangrila Lake", "Katpana (Sarfaranga) Cold Desert", "Upper Kachura Lake", "Sadpara Lake", "Manthokha Waterfall", "Shigar Valley"],
    pricePerPerson: 40000, couplePrice: NA,
    accommodationStatus: "included", hotelNights: 4, hotelCategory: "Deluxe hotel", breakfastIncluded: true,
    occupancy: "Quad sharing basis",
    roomNote: "Four hotel nights in a double room with an additional mattress, priced on a quad-sharing basis. Each traveler does not get a private double room.",
    departureSchedule: [], departureCityNote: "Contact for details",
    transport: "Prado vehicle for five days, including fuel and driver",
    inclusions: [
      "Four nights in a deluxe hotel, including breakfast",
      "One double room with an additional mattress (per the stated occupancy arrangement)",
      "Daily breakfast at the hotel restaurant",
      "Sightseeing at the listed attractions",
      "Prado vehicle for five days, including fuel and driver",
      "Transportation expenses according to the itinerary",
      "Tolls and taxes",
      "Driver expenses",
      "Transfers according to the confirmed program"
    ],
    notes: ["Other sightseeing stops follow the confirmed itinerary."] },

  { ...common, id: "hunza-skardu-explorer", name: "Hunza and Skardu Explorer", group: "detailed", durationDays: 8,
    destinationIds: ["hunza", "skardu"], destinations: ["Hunza", "Skardu", "Shigar Valley"],
    description: "An extended tour combining the mountains, lakes, historic forts and scenic attractions of Hunza and Skardu.",
    attractions: ["Passu Cones", "Attabad Lake", "Hussaini Suspension Bridge", "Altit Fort", "Baltit Fort", "Eagle's Nest", "Rakaposhi Viewpoint", "Three Mountain Junction", "Karimabad Bazaar",
                  "Shangrila Lake", "Katpana (Sarfaranga) Cold Desert", "Upper Kachura Lake", "Sadpara Lake", "Manthokha Waterfall", "Shigar Valley"],
    pricePerPerson: 62000, couplePrice: NA,
    accommodationStatus: "included", hotelNights: 7, hotelCategory: "Deluxe hotel (Skardu 4 nights, Hunza 3 nights)", breakfastIncluded: true,
    occupancy: "Quad sharing basis",
    roomNote: "Seven hotel nights (4 in Skardu, 3 in Hunza) within the eight-day tour, in a double room with an additional mattress on a quad-sharing basis.",
    departureSchedule: [], departureCityNote: "Contact for details",
    transport: NA,
    inclusions: [
      "Four nights in a deluxe hotel in Skardu, including breakfast",
      "Three nights in a deluxe hotel in Hunza, including breakfast",
      "One double room with an additional mattress (per the stated occupancy arrangement)",
      "Daily breakfast at the hotel restaurant",
      "Sightseeing at the listed attractions",
      "Pick-up and drop-off from Skardu Airport"
    ],
    notes: ["Other transport arrangements were not specified in the supplied information; confirm with the operator."] },

  /* ---------- Group B: reference offers (supplied by Arshyan Travels & Tours; not affiliated) ---------- */
  { ...common, id: "mukshpuri-murree-pipeline", name: "Mukshpuri Top / Murree Pipeline", group: "reference", durationDays: 1,
    destinationIds: ["murree-galyat"], destinations: ["Murree"], description: "One-day outing to Mukshpuri Top and the Murree Pipeline track.",
    attractions: ["Mukshpuri Top", "Murree Pipeline"], pricePerPerson: 7500, couplePrice: 15000,
    departureSchedule: [dep(null, ["Saturday"], "night")] },
  { ...common, id: "umbrella-waterfall", name: "Umbrella Waterfall", group: "reference", durationDays: 1,
    destinationIds: ["murree-galyat"], destinations: ["Murree / Galyat"], description: "One-day trip to Umbrella Waterfall.",
    attractions: ["Umbrella Waterfall"], pricePerPerson: 7500, couplePrice: 15000,
    departureSchedule: [dep(null, ["Saturday"], "night")] },
  { ...common, id: "shogran-siri-paye-2d", name: "Shogran / Siri Paye", group: "reference", durationDays: 2,
    destinationIds: ["shogran"], destinations: ["Shogran", "Siri Paye"], description: "Two-day tour to Shogran and Siri Paye.",
    attractions: ["Shogran", "Siri Paye"], pricePerPerson: 12500, couplePrice: 28000,
    departureSchedule: [dep(null, ["Friday"], "night")] },
  { ...common, id: "swat-kalam-malam-jabba-3d", name: "Swat / Kalam / Malam Jabba", group: "reference", durationDays: 3,
    destinationIds: ["swat-kalam"], destinations: ["Swat", "Kalam", "Malam Jabba"], description: "Three-day tour through Swat, Kalam and Malam Jabba.",
    attractions: ["Swat", "Kalam", "Malam Jabba"], pricePerPerson: 15000, couplePrice: 36000,
    departureSchedule: [dep(null, ["Monday", "Thursday"], "night")] },
  { ...common, id: "neelum-valley-3d", name: "Neelum Valley, Azad Jammu and Kashmir", group: "reference", durationDays: 3,
    destinationIds: ["neelum"], destinations: ["Neelum Valley"], description: "Three-day tour of Neelum Valley in Azad Jammu and Kashmir.",
    attractions: ["Neelum Valley"], pricePerPerson: 15000, couplePrice: 36000,
    departureSchedule: [dep(null, ["Monday", "Thursday"], "night")] },
  { ...common, id: "kumrat-valley-3d", name: "Kumrat Valley", group: "reference", durationDays: 3,
    destinationIds: ["kumrat"], destinations: ["Kumrat Valley"], description: "Three-day tour of Kumrat Valley.",
    attractions: ["Kumrat Valley"], pricePerPerson: 15000, couplePrice: 36000,
    departureSchedule: [dep(null, ["Monday", "Thursday"], "night")] },
  { ...common, id: "taobat-arang-kel-4d", name: "Taobat / Arang Kel, Azad Jammu and Kashmir", group: "reference", durationDays: 4,
    destinationIds: ["arang-kel", "neelum"], destinations: ["Taobat", "Arang Kel"], description: "Four-day tour to Taobat and Arang Kel in Azad Jammu and Kashmir.",
    attractions: ["Taobat", "Arang Kel"], pricePerPerson: 20000, couplePrice: 45000,
    departureSchedule: [dep(null, ["Wednesday"], "night")] },
  { ...common, id: "hunza-khunjerab-5d", name: "Hunza / Khunjerab Pass", group: "reference", durationDays: 5,
    destinationIds: ["hunza"], destinations: ["Hunza", "Khunjerab Pass"], description: "Five-day tour of Hunza including Khunjerab Pass.",
    attractions: ["Hunza", "Khunjerab Pass"], pricePerPerson: 24000, couplePrice: 55000,
    departureSchedule: [dep(null, ["Tuesday", "Friday"], "night")] },
  { ...common, id: "fairy-meadows-nanga-parbat-5d", name: "Fairy Meadows / Nanga Parbat Viewpoint", group: "reference", durationDays: 5,
    destinationIds: ["fairy-meadows"], destinations: ["Fairy Meadows"], description: "Five-day tour to Fairy Meadows and the Nanga Parbat viewpoint.",
    attractions: ["Fairy Meadows", "Nanga Parbat Viewpoint"], pricePerPerson: 24000, couplePrice: 55000,
    departureSchedule: [dep(null, ["Tuesday", "Friday"], "night")] },
  { ...common, id: "astore-minimerg-rainbow-6d", name: "Astore / Minimerg / Rainbow Lake", group: "reference", durationDays: 6,
    destinationIds: ["astore-minimerg"], destinations: ["Astore", "Minimerg"], description: "Six-day tour through Astore, Minimerg and Rainbow Lake.",
    attractions: ["Astore", "Minimerg", "Rainbow Lake"], pricePerPerson: 40000, couplePrice: 90000,
    departureSchedule: [dep(null, ["Monday"], "night")],
    flags: ["A similar Astore / Minimerg group package is listed elsewhere with a different duration. Confirm before publication."] },
  { ...common, id: "skardu-deosai-6d", name: "Skardu / Deosai", group: "reference", durationDays: 6,
    destinationIds: ["skardu"], destinations: ["Skardu", "Deosai"], description: "Six-day tour of Skardu and Deosai.",
    attractions: ["Skardu", "Deosai"], pricePerPerson: 26000, couplePrice: 60000,
    departureSchedule: [dep(null, ["Monday"], "night")] },
  { ...common, id: "skardu-hunza-naltar-8d", name: "Skardu / Hunza / Naltar Valley", group: "reference", durationDays: 8,
    destinationIds: ["skardu", "hunza"], destinations: ["Skardu", "Hunza", "Naltar Valley"], description: "Eight-day tour covering Skardu, Hunza and Naltar Valley.",
    attractions: ["Skardu", "Hunza", "Naltar Valley"], pricePerPerson: 34000, couplePrice: 80000,
    departureSchedule: [dep(null, ["Monday", "Friday"], "night")] },

  /* ---------- Group C: weekly group tours ---------- */
  { ...common, id: "weekly-skardu-hunza-deosai-naran-china-8d", name: "Skardu / Hunza / Deosai / Naran / China Border", group: "weekly-group", durationDays: 8,
    destinationIds: ["skardu", "hunza", "naran-kaghan"], destinations: ["Skardu", "Hunza", "Deosai", "Naran", "China Border"],
    description: "Weekly group departure covering Skardu, Hunza, Deosai, Naran and the China border.",
    attractions: ["Skardu", "Hunza", "Deosai", "Naran", "China Border"], pricePerPerson: 38000, couplePrice: NA,
    departureSchedule: [dep("Lahore", ["Monday", "Friday"], "night"), dep("Islamabad", ["Tuesday", "Saturday"], "morning")] },
  { ...common, id: "weekly-astore-fairy-minimerg-deosai-rama-8d", name: "Astore / Fairy Meadows / Minimerg / Deosai / Rama Meadows", group: "weekly-group", durationDays: 8,
    destinationIds: ["astore-minimerg", "fairy-meadows", "skardu"], destinations: ["Astore", "Fairy Meadows", "Minimerg", "Deosai", "Rama Meadows"],
    description: "Weekly group departure through Astore, Fairy Meadows, Minimerg, Deosai and Rama Meadows.",
    attractions: ["Astore", "Fairy Meadows", "Minimerg", "Deosai", "Rama Meadows"], pricePerPerson: 50000, couplePrice: NA,
    departureSchedule: [dep("Lahore", ["Friday"], "night"), dep("Islamabad", ["Saturday"], "morning")] },
  { ...common, id: "weekly-skardu-deosai-sadpara-shangrila-shigar-6d", name: "Skardu / Deosai / Sadpara / Shangrila / Shigar", group: "weekly-group", durationDays: 6,
    destinationIds: ["skardu"], destinations: ["Skardu", "Deosai", "Sadpara", "Shangrila", "Shigar"],
    description: "Weekly group departure to Skardu, Deosai, Sadpara, Shangrila and Shigar.",
    attractions: ["Skardu", "Deosai", "Sadpara", "Shangrila", "Shigar"], pricePerPerson: 32000, couplePrice: NA,
    departureSchedule: [dep("Lahore", ["Monday", "Friday"], "night"), dep("Islamabad", ["Tuesday", "Saturday"], "morning")] },
  { ...common, id: "weekly-hunza-china-naltar-altit-attabad-5d", name: "Hunza / China Border / Naltar / Altit Fort / Attabad Lake", group: "weekly-group", durationDays: 5,
    destinationIds: ["hunza"], destinations: ["Hunza", "China Border", "Naltar", "Altit Fort", "Attabad Lake"],
    description: "Weekly group departure to Hunza, the China border, Naltar, Altit Fort and Attabad Lake.",
    attractions: ["Hunza", "China Border", "Naltar", "Altit Fort", "Attabad Lake"], pricePerPerson: 28000, couplePrice: NA,
    departureSchedule: [dep("Lahore", ["Tuesday", "Friday"], "night"), dep("Islamabad", ["Wednesday", "Saturday"], "morning")] },
  { ...common, id: "weekly-fairy-meadows-reflection-beyal-5d", name: "Fairy Meadows / Reflection Lake / Beyal Camp", group: "weekly-group", durationDays: 5,
    destinationIds: ["fairy-meadows"], destinations: ["Fairy Meadows", "Reflection Lake", "Beyal Camp"],
    description: "Weekly group departure to Fairy Meadows, Reflection Lake and Beyal Camp.",
    attractions: ["Fairy Meadows", "Reflection Lake", "Beyal Camp"], pricePerPerson: 28000, couplePrice: NA,
    departureSchedule: [dep("Lahore", ["Tuesday", "Friday"], "night"), dep("Islamabad", ["Wednesday", "Saturday"], "morning")] },
  { ...common, id: "weekly-astore-minimerg-rama-deosai-rainbow-5d", name: "Astore / Minimerg / Rama Lake / Deosai / Rainbow Lake", group: "weekly-group", durationDays: 5,
    destinationIds: ["astore-minimerg", "skardu"], destinations: ["Astore", "Minimerg", "Rama Lake", "Deosai", "Rainbow Lake"],
    description: "Weekly group departure to Astore, Minimerg, Rama Lake, Deosai and Rainbow Lake.",
    attractions: ["Astore", "Minimerg", "Rama Lake", "Deosai", "Rainbow Lake"], pricePerPerson: 38000, couplePrice: NA,
    departureSchedule: [dep("Lahore", ["Friday"], "night"), dep("Islamabad", ["Saturday"], "morning")],
    flags: ["Duration discrepancy: the source materials list this package as both 6 days and 5 days. The 5-day value is shown pending confirmation."] },
  { ...common, id: "weekly-taobat-arang-kel-sharda-kel-neelum-4d", name: "Taobat / Arang Kel / Sharda / Kel / Neelum Valley", group: "weekly-group", durationDays: 4,
    destinationIds: ["arang-kel", "neelum"], destinations: ["Taobat", "Arang Kel", "Sharda", "Kel", "Neelum Valley"],
    description: "Weekly group departure to Taobat, Arang Kel, Sharda, Kel and Neelum Valley.",
    attractions: ["Taobat", "Arang Kel", "Sharda", "Kel", "Neelum Valley"], pricePerPerson: 22000, couplePrice: NA,
    departureSchedule: [dep("Lahore", ["Wednesday"], "night"), dep("Islamabad", ["Thursday"], "morning")] },
  { ...common, id: "weekly-kumrat-jahaz-katora-kund-4d", name: "Kumrat / Jahaz Banda / Katora Lake / Kund Banda / Forest", group: "weekly-group", durationDays: 4,
    destinationIds: ["kumrat"], destinations: ["Kumrat", "Jahaz Banda", "Katora Lake", "Kund Banda"],
    description: "Weekly group departure to Kumrat, Jahaz Banda, Katora Lake, Kund Banda and the forest.",
    attractions: ["Kumrat", "Jahaz Banda", "Katora Lake", "Kund Banda", "Forest"], pricePerPerson: 24000, couplePrice: NA,
    departureSchedule: [dep("Lahore", ["Wednesday"], "night"), dep("Islamabad", ["Thursday"], "morning")] },
  { ...common, id: "weekly-neelum-arang-sharda-kutton-3d", name: "Neelum Valley / Arang Kel / Sharda / Kutton Waterfall", group: "weekly-group", durationDays: 3,
    destinationIds: ["neelum", "arang-kel"], destinations: ["Neelum Valley", "Arang Kel", "Sharda", "Kutton Waterfall"],
    description: "Weekly group departure to Neelum Valley, Arang Kel, Sharda and Kutton Waterfall.",
    attractions: ["Neelum Valley", "Arang Kel", "Sharda", "Kutton Waterfall"], pricePerPerson: 17000, couplePrice: NA,
    departureSchedule: [dep("Lahore", ["Monday", "Thursday"], "night"), dep("Islamabad", ["Tuesday", "Friday"], "morning")] },
  { ...common, id: "weekly-naran-shogran-babusar-saif-3d", name: "Naran / Shogran / Babusar Top / Saif-ul-Malook", group: "weekly-group", durationDays: 3,
    destinationIds: ["naran-kaghan", "shogran"], destinations: ["Naran", "Shogran", "Babusar Top", "Saif-ul-Malook"],
    description: "Weekly group departure to Naran, Shogran, Babusar Top and Saif-ul-Malook.",
    attractions: ["Naran", "Shogran", "Babusar Top", "Saif-ul-Malook"], pricePerPerson: 18000, couplePrice: NA,
    departureSchedule: [dep("Lahore", ["Monday", "Thursday"], "night"), dep("Islamabad", ["Tuesday", "Friday"], "morning")] }
].map(p => ({
  /* defaults for packages that did not supply accommodation / inclusion data */
  accommodationStatus: "unspecified",
  hotelNights: NA, hotelCategory: NA, breakfastIncluded: NA, occupancy: NA, roomNote: null,
  transport: NA, inclusions: [], notes: [], flags: [], departureCityNote: null,
  ...p
}));

BT.packageGroups = {
  detailed:       { label: "Detailed northern tour", short: "Detailed tour" },
  reference:      { label: "Reference offer (supplied by Arshyan Travels & Tours)", short: "Reference offer" },
  "weekly-group": { label: "Weekly group tour", short: "Weekly group" }
};

/* ---------- Hotels & stays --------------------------------------------------
   Seed content only: names were supplied in the brief. Types are indicative
   and nothing has been verified (no prices, ratings, contacts, amenities).
   ------------------------------------------------------------------------- */
BT.hotelRegions = {
  hunza:   { label: "Hunza & Karakoram Highway", destinationId: "hunza" },
  skardu:  { label: "Skardu & Baltistan", destinationId: "skardu" },
  gilgit:  { label: "Gilgit & Astore", destinationId: "astore-minimerg" },
  fairy:   { label: "Fairy Meadows", destinationId: "fairy-meadows" },
  naran:   { label: "Naran, Kaghan & Shogran", destinationId: "naran-kaghan" },
  swat:    { label: "Swat & surrounding regions", destinationId: "swat-kalam" },
  neelum:  { label: "Neelum Valley & Arang Kel", destinationId: "neelum" },
  murree:  { label: "Murree & Galyat", destinationId: "murree-galyat" }
};

const H = (region, type, names) => names.map(name => ({
  id: `${region}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}`,
  name, region, accommodationType: type,
  destination: BT.hotelRegions[region].label,
  destinationId: BT.hotelRegions[region].destinationId,
  description: `Accommodation listed for ${BT.hotelRegions[region].label}. Property details have not been verified by BEYOND TRAVELS.`,
  image: null, amenities: [],
  pricePerNight: NA, rating: NA, officialUrl: "", contact: { phone: "", email: "" },
  verificationStatus: "unverified",
  /* Structured verification data. Fill ONLY from real, checked sources; null = unknown. */
  location: BT.hotelRegions[region].label,
  priceCurrency: "PKR", priceBasis: null, priceCategory: null, priceUpdatedAt: null, priceSource: null,
  ratingSource: null, reviewCount: null, ratingCheckedAt: null, ratingUrl: null,
  verifiedFields: [], verificationSource: null, verifiedAt: null, lastAvailabilityConfirmedAt: null,
  inquiryEnabled: true,
  /* Contact directory. Real properties have NO contact data until it is verified. */
  isDemo: false, contactStatus: "Contact details unavailable until verified", deliveryMode: "internal-demo",
  contactPerson: null
}));

BT.hotels = [
  /* Clearly fictional demo property so the inquiry workflow can be tested.
     Uses the reserved example.com domain and a placeholder phone; never a real hotel. */
  {
    id: "demo-hunza-view-demo-hotel", name: "Hunza View Demo Hotel", region: "hunza", accommodationType: "Hotel",
    destination: BT.hotelRegions.hunza.label, destinationId: "hunza", location: BT.hotelRegions.hunza.label,
    description: "DEMO LISTING (fictional). Used only to test the inquiry and PDF receipt workflow. It is not a real property.",
    image: null, amenities: [], pricePerNight: NA, rating: NA, officialUrl: "",
    contact: { phone: "+00 000 0000000 (placeholder, not a real number)", email: "demo-hotel@example.com" },
    contactPerson: "Demo Hotel Coordinator", contactStatus: "Demo contact: not verified", deliveryMode: "internal-demo",
    isDemo: true, verificationStatus: "unverified",
    priceCurrency: "PKR", priceBasis: null, priceCategory: null, priceUpdatedAt: null, priceSource: null,
    ratingSource: null, reviewCount: null, ratingCheckedAt: null, ratingUrl: null,
    verifiedFields: [], verificationSource: null, verifiedAt: null, lastAvailabilityConfirmedAt: null, inquiryEnabled: true
  },
  ...H("hunza", "Hotel", ["Serena Altit Fort Residence", "Hard Rock Hotel Hunza", "Eagle's Nest Hotel", "Best Western Premier Hunza", "Luxus Hunza", "Sost Serena Hotel"]),
  ...H("hunza", "Resort", ["Famree Resort Hunza"]),
  ...H("hunza", "Lodge", ["Danatum Passu"]),
  ...H("skardu", "Resort", ["Shangrila Resort Skardu", "FortuNorth Resorts", "Maqam Hotel and Resort Khaplu", "Brookfall Resort Khaplu"]),
  ...H("skardu", "Hotel", ["Dewanekhas Hotel & Restaurant", "Serena Shigar Fort", "River View Hotel Shigar", "Serena Khaplu Palace"]),
  ...H("skardu", "Lodge", ["Mountain Lodge Skardu"]),
  ...H("gilgit", "Hotel", ["Ramada Hotel Gilgit", "Destination Hotel Gilgit", "Rama Gateway Hotel", "Meer Hotel"]),
  ...H("fairy", "Cottage", ["Fairy Meadow Cottages"]),
  ...H("fairy", "Lodge", ["Fairy Meadows Broad View", "Raikote Gazebo", "Raikote Sarai"]),
  ...H("naran", "Hotel", ["Pine Park Hotel Naran", "Belmont Naran", "Pine Park Hotel Shogran", "Pine Park Hotel Balakot"]),
  ...H("swat", "Hotel", ["Serena Hotel Swat"]),
  ...H("swat", "Resort", ["Pearl-Continental Hotel Malam Jabba"]),
  ...H("neelum", "Hotel", ["Hotel Neelum Elites"]),
  ...H("neelum", "Resort", ["Green Village Resorts", "Jagran Resort Kutton", "Wadi Resort", "Parbat Resort", "Arangkel Ecovista Resorts"]),
  ...H("neelum", "Lodge", ["Sharda Lodge Neelum Valley", "Khanabadosh AJK", "Wanderlust Chapter 1", "Wanderlust Chapter 2"]),
  ...H("murree", "Resort", ["Pearl Continental Bhurban"]),
  ...H("murree", "Hotel", ["Cecil by Pearl Continental", "Grand Heights Hotel Murree", "Green Retreat Hotel", "Summer Retreat Hotel"])
];

/* ---------- Accommodation preference options -------------------------------- */
BT.accommodationOptions = [
  { value: "hotel",       title: "Package with hotel accommodation", icon: "bi-building",
    text: "Use the hotel stay described in the package, where one is listed." },
  { value: "transport",   title: "Transport & sightseeing only", icon: "bi-truck",
    text: "I will arrange accommodation independently. Needs a custom quote." },
  { value: "own",         title: "I will use my own cottage", icon: "bi-house-heart",
    text: "I have my own cottage or family accommodation. Needs a custom quote." },
  { value: "help",        title: "Help me find a hotel separately", icon: "bi-search-heart",
    text: "Suggest properties; I'll book the stay apart from the tour." }
];

/* ---------- Editorial previews, FAQ ------------------------------------------ */
BT.articles = [
  { id: "hunza-season", title: "Best Time to Visit Hunza", tag: "Hunza", icon: "bi-flower1",
    teaser: "Discover how the changing seasons transform Hunza's mountain landscapes, orchards, and scenic viewpoints.",
    imageAlt: "Hunza Valley with the Karakoram mountains rising above terraced fields and orchards",
    imageSource: "Wikimedia Commons (loaded from Wikipedia lead photos)", publicationStatus: "coming-soon", articleUrl: null, publishedAt: null },
  { id: "skardu-lakes", title: "Exploring Skardu and Its Lakes", tag: "Skardu", icon: "bi-water",
    teaser: "Explore Skardu's turquoise lakes, dramatic mountain scenery, and memorable lakeside destinations.",
    imageAlt: "A turquoise lake near Skardu surrounded by Karakoram mountains",
    imageSource: "Wikimedia Commons (loaded from Wikipedia lead photos)", publicationStatus: "coming-soon", articleUrl: null, publishedAt: null },
  { id: "fairy-meadows-guide", title: "A Guide to Fairy Meadows", tag: "Fairy Meadows", icon: "bi-tree",
    teaser: "Learn about the alpine meadows, mountain views, access routes, and practical considerations for visiting Fairy Meadows.",
    imageAlt: "Fairy Meadows alpine meadow with Nanga Parbat in the background",
    imageSource: "Wikimedia Commons (loaded from Wikipedia lead photos)", publicationStatus: "coming-soon", articleUrl: null, publishedAt: null },
  { id: "arang-kel", title: "Discovering Arang Kel", tag: "Neelum Valley", icon: "bi-compass",
    teaser: "Discover a scenic hilltop village in Azad Jammu and Kashmir and learn about its trails, access, and surrounding attractions.",
    imageAlt: "Arang Kel hilltop village above the green Neelum Valley",
    imageSource: "Wikimedia Commons (loaded from Wikipedia lead photos)", publicationStatus: "coming-soon", articleUrl: null, publishedAt: null },
  { id: "packing", title: "Essential Items for a Northern Pakistan Trip", tag: "Planning", icon: "bi-backpack2",
    teaser: "Prepare for changing mountain weather with practical packing tips for clothing, sun protection, documents, and essential travel equipment.",
    imageAlt: "Backpack and hiking gear prepared for a mountain trip",
    imageSource: "Wikimedia Commons (illustrative photo)", publicationStatus: "coming-soon", articleUrl: null, publishedAt: null }
];

/* Cover-photo candidates for guides (tried in order; "*" = the exact subject). */
BT.wikiArticles = {
  "hunza-season": ["Hunza Valley", "Karimabad, Hunza", "Attabad Lake"],
  "skardu-lakes": ["Upper Kachura Lake", "Sadpara Lake", "Shangrila Resort", "Skardu"],
  "fairy-meadows-guide": ["Fairy Meadows", "Nanga Parbat"],
  "arang-kel": ["Arang Kel", "Neelum Valley"],
  "packing": ["Backpacking (travel)", "Trekking", "Hiking"]
};

BT.faqs = [
  { q: "Can I book a trip without hotel accommodation?",
    a: "You can submit an inquiry for transport and sightseeing only, or tell us you will use your own cottage. No hotel-free rate has been confirmed for any package yet, so these requests receive a custom quote rather than an automatic price." },
  { q: "Are hotels included in every package?",
    a: "No. Only Skardu Explorer and Hunza and Skardu Explorer list hotel nights. For the other packages, accommodation terms were not specified, so please ask before booking." },
  { q: "Can I customize a tour?",
    a: "Yes, you can request changes in the booking inquiry. A modified itinerary is priced separately, and the original package price does not automatically apply." },
  { q: "Are couple prices different from per-person prices?",
    a: "Where a couple price is listed it is a separate rate and is not always double the per-person price. It applies only to bookings made as couples. Weekly group tours currently list per-person prices only." },
  { q: "Where can I join a group tour?",
    a: "Reference pickup cities are Lahore, Gujranwala, Sialkot, Islamabad and Faisalabad. Weekly group departures are listed from Lahore and Islamabad. Travelers from Karachi and Multan may be able to join from Lahore or Islamabad, subject to the operator's arrangements." },
  { q: "How can I confirm the departure schedule?",
    a: "Schedules shown here may need confirmation before booking. Submit an inquiry with your preferred date and the operator will confirm." },
  { q: "What happens if a route is affected by weather?",
    a: "Mountain routes can be affected by weather and road conditions. We have no confirmed policy text to publish yet, so please ask the operator about changes and refunds before you book." },
  { q: "How do I ask about hotel availability?",
    a: "Use the Ask About Availability button on a hotel card. It opens the contact form with the property pre-filled. This site does not check live room availability." },
  { q: "Are remote destinations accessible throughout the year?",
    a: "Access depends on season, snow and road conditions, and we have not published verified access dates. Ask about your preferred travel month in your inquiry." }
];

/* ==========================================================================
   PHOTO SOURCES (Wikipedia / Wikimedia Commons)
   Each entry lists Wikipedia article titles, tried in order. The first one that
   has a freely licensed lead photo is used (see js/images.js). A leading "*"
   marks an article about the property itself; anything else is an area photo of
   the place where the property is located and is labelled "Area photo".
   To use your own picture instead, set a path in BT.images (above) or add a
   full https:// image URL as the first candidate.
   ========================================================================== */
BT.wikiDestinations = {
  hunza:             ["Hunza Valley", "Karimabad, Hunza", "Attabad Lake"],
  skardu:            ["Skardu", "Upper Kachura Lake", "Skardu District"],
  "fairy-meadows":   ["Fairy Meadows", "Nanga Parbat"],
  "naran-kaghan":    ["Kaghan Valley", "Lake Saiful Muluk", "Naran"],
  "swat-kalam":      ["Kalam, Pakistan", "Swat Valley", "Swat District"],
  kumrat:            ["Kumrat Valley", "Upper Dir District"],
  neelum:            ["Neelum Valley", "Neelum District"],
  "arang-kel":       ["Arang Kel", "Neelum Valley"],
  shogran:           ["Shogran", "Siri Paye", "Kaghan Valley"],
  "astore-minimerg": ["Astore Valley", "Minimarg", "Astore District", "Nanga Parbat"],
  "chitral-kalash":  ["Kalash Valleys", "Bumburet", "Chitral", "Kalasha people"],
  "murree-galyat":   ["Murree", "Nathia Gali", "Galyat"]
};

/* Attraction name -> article titles (used for the photo gallery in destination details) */
BT.wikiAttractions = {
  "Passu Cones": ["Passu Cones", "Passu, Gojal"],
  "Attabad Lake": ["Attabad Lake"],
  "Hussaini Suspension Bridge": ["Hussaini Bridge", "Hussaini Suspension Bridge"],
  "Altit Fort": ["Altit Fort"],
  "Baltit Fort": ["Baltit Fort"],
  "Eagle's Nest": ["Duikar", "Eagle's Nest, Hunza"],
  "Rakaposhi Viewpoint": ["Rakaposhi"],
  "Karimabad Bazaar": ["Karimabad, Hunza"],
  "Shangrila Lake": ["Lower Kachura Lake", "Shangrila Resort"],
  "Katpana (Sarfaranga) Cold Desert": ["Cold desert, Skardu", "Katpana Desert", "Sarfaranga Cold Desert"],
  "Upper Kachura Lake": ["Upper Kachura Lake"],
  "Sadpara Lake": ["Sadpara Lake"],
  "Manthokha Waterfall": ["Manthokha Waterfall"],
  "Shigar Valley": ["Shigar Valley", "Shigar Fort"],
  "Deosai": ["Deosai National Park", "Deosai Plains"],
  "Nanga Parbat viewpoint": ["Nanga Parbat"],
  "Reflection Lake": ["Fairy Meadows"],
  "Raikot Bridge": ["Raikot Bridge", "Raikot Glacier"],
  "Saif-ul-Malook Lake": ["Lake Saiful Muluk", "Saiful Muluk"],
  "Babusar Top": ["Babusar Pass"],
  "Lulusar Lake": ["Lulusar Lake"],
  "Kunhar River": ["Kunhar River"],
  "Kalam": ["Kalam, Pakistan"],
  "Malam Jabba": ["Malam Jabba"],
  "Swat River": ["Swat River"],
  "Mahodand Lake area": ["Mahodand Lake"],
  "Jahaz Banda": ["Jahaz Banda", "Kumrat Valley"],
  "Katora Lake": ["Katora Lake"],
  "Kumrat forest": ["Kumrat Valley"],
  "Sharda": ["Sharda, Azad Kashmir", "Sharda Peeth"],
  "Kel": ["Kel, Azad Kashmir"],
  "Kutton Waterfall": ["Kutton Waterfall"],
  "Neelum River": ["Neelum River"],
  "Arang Kel village": ["Arang Kel"],
  "Taobat": ["Taobat"],
  "Siri Paye": ["Siri Paye"],
  "Shogran plateau": ["Shogran"],
  "Rama Lake": ["Rama Lake"],
  "Rama Meadows": ["Rama Lake", "Astore Valley"],
  "Minimerg": ["Minimarg"],
  "Rainbow Lake": ["Rainbow Lake (Astore)", "Rainbow Lake, Pakistan"],
  "Bumburet": ["Bumburet", "Kalash Valleys"],
  "Rumbur": ["Rumbur Valley", "Rumbur"],
  "Birir": ["Birir Valley", "Birir"],
  "Chitral Fort": ["Chitral Fort"],
  "Mukshpuri Top": ["Mukshpuri", "Murree"],
  "Umbrella Waterfall": ["Murree"],
  "Murree Mall Road": ["Murree", "Mall Road, Murree"],
  "Nathia Gali": ["Nathia Gali"]
};

/* Package-specific cover photos (otherwise the first destination's photo is used) */
BT.wikiPackages = {
  "mukshpuri-murree-pipeline": ["Mukshpuri", "Murree"],
  "umbrella-waterfall": ["Murree", "Galyat"],
  "shogran-siri-paye-2d": ["Siri Paye", "Shogran"],
  "swat-kalam-malam-jabba-3d": ["Malam Jabba", "Kalam, Pakistan"],
  "hunza-khunjerab-5d": ["Khunjerab Pass", "Hunza Valley"],
  "fairy-meadows-nanga-parbat-5d": ["Fairy Meadows", "Nanga Parbat"],
  "skardu-deosai-6d": ["Deosai National Park", "Skardu"],
  "skardu-hunza-naltar-8d": ["Naltar Valley", "Hunza Valley", "Skardu"],
  "hunza-skardu-explorer": ["Hunza Valley", "Skardu"],
  "skardu-explorer": ["Upper Kachura Lake", "Skardu"],
  "weekly-skardu-hunza-deosai-naran-china-8d": ["Khunjerab Pass", "Deosai National Park"],
  "weekly-astore-fairy-minimerg-deosai-rama-8d": ["Rama Lake", "Astore Valley", "Fairy Meadows"],
  "weekly-skardu-deosai-sadpara-shangrila-shigar-6d": ["Sadpara Lake", "Deosai National Park"],
  "weekly-hunza-china-naltar-altit-attabad-5d": ["Attabad Lake", "Altit Fort"],
  "weekly-fairy-meadows-reflection-beyal-5d": ["Fairy Meadows", "Nanga Parbat"],
  "weekly-astore-minimerg-rama-deosai-rainbow-5d": ["Rama Lake", "Minimarg", "Astore Valley"],
  "weekly-naran-shogran-babusar-saif-3d": ["Lake Saiful Muluk", "Babusar Pass"],
  "weekly-neelum-arang-sharda-kutton-3d": ["Kutton Waterfall", "Neelum Valley"]
};

/* Hotel name -> candidate titles. "*Title" = the property itself. */
BT.wikiHotels = {
  "Serena Altit Fort Residence": ["Altit Fort"],
  "Hard Rock Hotel Hunza": ["Baltit Fort", "Karimabad, Hunza"],
  "Hunza View Demo Hotel": ["Hunza Valley", "Karimabad, Hunza"],
  "Eagle's Nest Hotel": ["Duikar", "Karimabad, Hunza"],
  "Best Western Premier Hunza": ["Karimabad, Hunza"],
  "Luxus Hunza": ["Attabad Lake", "Karimabad, Hunza"],
  "Sost Serena Hotel": ["Sost, Pakistan", "Khunjerab Pass"],
  "Famree Resort Hunza": ["Karimabad, Hunza", "Hunza Valley"],
  "Danatum Passu": ["Passu Cones", "Passu, Gojal"],
  "Shangrila Resort Skardu": ["*Shangrila Resort", "Lower Kachura Lake"],
  "FortuNorth Resorts": ["Upper Kachura Lake", "Skardu"],
  "Maqam Hotel and Resort Khaplu": ["Khaplu", "Khaplu Palace"],
  "Brookfall Resort Khaplu": ["Khaplu", "Ghanche District"],
  "Dewanekhas Hotel & Restaurant": ["Skardu"],
  "Serena Shigar Fort": ["*Shigar Fort"],
  "River View Hotel Shigar": ["Shigar Valley", "Shigar Fort"],
  "Serena Khaplu Palace": ["*Khaplu Palace"],
  "Mountain Lodge Skardu": ["Skardu", "Sadpara Lake"],
  "Ramada Hotel Gilgit": ["Gilgit"],
  "Destination Hotel Gilgit": ["Gilgit"],
  "Rama Gateway Hotel": ["Astore Valley", "Rama Lake"],
  "Meer Hotel": ["Gilgit"],
  "Fairy Meadow Cottages": ["Fairy Meadows"],
  "Fairy Meadows Broad View": ["Fairy Meadows", "Nanga Parbat"],
  "Raikote Gazebo": ["Raikot Bridge", "Fairy Meadows"],
  "Raikote Sarai": ["Raikot Bridge", "Fairy Meadows"],
  "Pine Park Hotel Naran": ["Naran", "Kaghan Valley"],
  "Belmont Naran": ["Naran", "Lake Saiful Muluk"],
  "Pine Park Hotel Shogran": ["Shogran", "Siri Paye"],
  "Pine Park Hotel Balakot": ["Balakot", "Kunhar River"],
  "Serena Hotel Swat": ["Swat District", "Mingora"],
  "Pearl-Continental Hotel Malam Jabba": ["*Pearl-Continental Hotel, Malam Jabba", "Malam Jabba"],
  "Hotel Neelum Elites": ["Neelum Valley"],
  "Green Village Resorts": ["Neelum Valley"],
  "Jagran Resort Kutton": ["Kutton Waterfall", "Neelum Valley"],
  "Wadi Resort": ["Neelum Valley"],
  "Parbat Resort": ["Neelum Valley"],
  "Arangkel Ecovista Resorts": ["Arang Kel"],
  "Sharda Lodge Neelum Valley": ["Sharda, Azad Kashmir", "Sharda Peeth"],
  "Khanabadosh AJK": ["Neelum Valley"],
  "Wanderlust Chapter 1": ["Neelum Valley"],
  "Wanderlust Chapter 2": ["Neelum Valley"],
  "Pearl Continental Bhurban": ["*Pearl-Continental Hotel, Bhurban", "Bhurban"],
  "Cecil by Pearl Continental": ["Murree"],
  "Grand Heights Hotel Murree": ["Murree"],
  "Green Retreat Hotel": ["Murree", "Nathia Gali"],
  "Summer Retreat Hotel": ["Murree", "Galyat"]
};

/* Helpers used by app.js: return a "|"-joined candidate list for a media box. */
BT.wikiFor = {
  destination: (id) => (BT.wikiDestinations[id] || []).join("|"),
  package: (pkg) => (BT.wikiPackages[pkg.id] || []).concat(BT.wikiDestinations[pkg.destinationIds[0]] || []).join("|"),
  hotel: (h) => (BT.wikiHotels[h.name] || []).concat(BT.wikiDestinations[h.destinationId] || []).join("|"),
  article: (id) => (BT.wikiArticles[id] || []).join("|"),
  attraction: (name) => (BT.wikiAttractions[name] || []).join("|")
};
