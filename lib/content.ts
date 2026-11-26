/**
 * Every business fact on the site lives here. Sources: the previous DroneFuze
 * site copy, FAQ and sitemap PDF. Do not add certifications, clients, specs or
 * statistics that are not in those sources.
 */

export const company = {
  name: "DroneFuze",
  tagline: "Aerial imagery turned into actionable intelligence.",
  phone: "+1 (949) 433-7838",
  phoneHref: "tel:+19494337838",
  email: "Admin@Dronefuze.com",
  bases: ["Las Vegas", "Hawaii"],
  credentials: ["FAA Part 107 certified pilots", "Fully insured for commercial operations"],
  social: {
    linkedin: "https://www.linkedin.com/in/drone-fuze-848a88431/",
    instagram: "https://www.instagram.com/dronefuze/",
  },
} as const;

export type Media = { type: "image" | "video"; src: string; poster?: string; alt: string };

export type Service = {
  id: string;
  title: string;
  summary: string;
  detail: string;
  thermal?: boolean;
  media: Media[];
};

const img = (slug: string, alt: string): Media => ({ type: "image", src: `/media/img/${slug}.webp`, alt });
const vid = (slug: string, alt: string): Media => ({
  type: "video",
  src: `/media/video/${slug}.mp4`,
  poster: `/media/video/${slug}.jpg`,
  alt,
});

export const commercial: Service[] = [
  {
    id: "pre-construction",
    title: "Pre-construction",
    summary: "A documented baseline before ground breaks.",
    detail:
      "A comprehensive visual record of the site before work begins, establishing a reliable baseline for progress monitoring, verification and dispute protection.",
    media: [
      img("res-const-1", "Aerial view of a graded lot before construction"),
      img("res-pre-const-4", "Wide aerial of cleared land beside a new road"),
    ],
  },
  {
    id: "construction-monitoring",
    title: "Construction monitoring",
    summary: "Visual proof of progress for investors and management.",
    detail:
      "Recurring flights give stakeholders a consistent record of the site without walking it. For most commercial developments we recommend weekly or bi-weekly flights.",
    media: [
      img("res-pre-const-2", "Overhead view of timber-framed homes under construction"),
      img("res-pre-const-3", "Oblique aerial of a residential build in progress"),
      img("res-pre-const-5", "Framed structures along a new street"),
    ],
  },
  {
    id: "ground-monitoring",
    title: "Ground monitoring",
    summary: "Aerial imagery paired with Matterport 3D.",
    detail:
      "Aerial imagery and Matterport 3D technology combine into a detailed digital replica of your project, so stakeholders can access the site remotely and interactively.",
    media: [vid("ground-monitoring", "Low pass over landscaped grounds and a pavilion")],
  },
  {
    id: "roofing",
    title: "Roofing",
    summary: "Find issues early, before they get expensive.",
    detail:
      "Regular inspections identify issues early, protect property value and reduce costly maintenance and compliance risks. Optional thermal imaging helps locate leaks and moisture.",
    thermal: true,
    media: [
      img("commercial-roof-1", "Flat commercial roof with rooftop equipment"),
      vid("roof-orbit", "Orbit around a commercial building roof"),
      img("commercial-roof-5", "Commercial roof at sunset with mountains behind"),
      img("commercial-roof-6", "Wide commercial roof and surrounding streets"),
    ],
  },
  {
    id: "solar",
    title: "Solar inspection",
    summary: "Find problems across thousands of panels.",
    detail:
      "Thermal imaging payloads detect heat anomalies and malfunctioning cells across an array, alongside clear visual imagery of the installation's condition.",
    thermal: true,
    media: [],
  },
  {
    id: "property-maintenance",
    title: "Property maintenance",
    summary: "Verify condition without scaffolding or lifts.",
    detail:
      "Detailed aerial imagery verifies project quality, with optional thermal imaging to identify potential leaks, moisture intrusion and other hidden issues.",
    thermal: true,
    media: [
      img("com-property-maint-3", "Office building and parking structure from the air"),
      vid("property-b", "Close pass along a parking structure facade"),
      img("property-main-3", "Apartment complex rooftops from above"),
      img("com-property-maint-7", "Glass facade inspected at close range"),
    ],
  },
];

export const residential: Service[] = [
  {
    id: "res-construction",
    title: "Construction monitoring",
    summary: "Follow your build against the timeline.",
    detail:
      "Video and photography of your construction project. Paired with the project timeline, it lets you follow progress from anywhere.",
    media: [
      img("res-pre-const-3", "Residential build in progress from above"),
      img("res-pre-const-2", "Framed homes from overhead"),
    ],
  },
  {
    id: "res-roofing",
    title: "Roofing",
    summary: "Make sure the work was done right.",
    detail: "Confirm no errors were made, with the option of a thermal inspection to identify potential leaks.",
    thermal: true,
    media: [img("commercial-roof-4", "Roof of a building among palm trees")],
  },
  {
    id: "res-real-estate",
    title: "Real estate",
    summary: "Listings that show the whole property.",
    detail: "Real estate videography and walkthroughs.",
    media: [
      img("res-realestate-3", "Modern home exterior at twilight"),
      img("res-realestate-4", "White contemporary home with palms"),
      img("res-realestate-5", "Two-storey home and driveway"),
    ],
  },
  {
    id: "res-special",
    title: "Automotive",
    summary: "High-end custom car and truck films.",
    detail: "Dynamic, high-speed aerial tracking that showcases vehicles with cinematic flair.",
    media: [img("res-special-car-2", "Custom sports car in a studio")],
  },
];

/** Real operating facts from the FAQ, in the order a job actually runs. */
export const operations = [
  {
    step: "Brief",
    title: "Tell us the site and what you need to see",
    body: "Progress records, an inspection, a listing film. We plan the flight around the deliverable.",
  },
  {
    step: "Fly",
    title: "Certified pilots, safety first",
    body: "If high winds, rain or poor visibility prevent a safe flight, we reschedule at the earliest window with no penalty.",
  },
  {
    step: "Process",
    title: "Imagery becomes information",
    body: "Progress photos, thermal readings, edited film or 3D mapping data, depending on the job.",
  },
  {
    step: "Deliver",
    title: "Fast turnaround",
    body: "Raw footage and basic progress photos in 24–48 hours. Edited marketing videos and 3D mapping in 3–5 business days.",
  },
] as const;

export const faqs = [
  {
    q: "Are your drone operators licensed and insured?",
    a: "Yes. All of our pilots are FAA Part 107 certified and carry comprehensive liability insurance tailored to commercial drone operations.",
  },
  {
    q: "Do you offer thermal imaging for solar inspections?",
    a: "Yes. We use thermal imaging payloads to detect heat anomalies, malfunctioning cells and potential roof leaks during solar and roofing inspections.",
  },
  {
    q: "How often should we schedule construction progress flights?",
    a: "For most commercial developments we recommend weekly or bi-weekly flights. That keeps a consistent, high-quality visual record of progress for stakeholders, investors and dispute protection.",
  },
  {
    q: "How quickly can we get the footage after a flight?",
    a: "Raw footage and basic progress photos usually arrive within 24–48 hours. Fully edited marketing videos or 3D mapping data take 3–5 business days, depending on complexity.",
  },
  {
    q: "What happens if the weather is bad?",
    a: "Safety and data quality come first. If high winds, rain or poor visibility prevent a safe flight, we reschedule at the earliest available window without any penalty.",
  },
  {
    q: "What areas do you service?",
    a: "Our central operations are in Las Vegas and Hawaii. We handle commercial projects, construction monitoring and real estate in these regions, and can travel for specialized assignments.",
  },
] as const;

export const serviceOptions = [
  "Construction monitoring",
  "Pre-construction baseline",
  "Roofing inspection",
  "Solar inspection",
  "Property maintenance",
  "Real estate",
  "Automotive film",
  "Something else",
] as const;
