/* =====================================================================
   THE DAILY EDITION: portfolio content
   ---------------------------------------------------------------------
   Every word on the page is rendered from this file, so editing the
   site means editing this file only.
   Source: LinkedIn profile export (Profile.pdf), Nov 2026.

   No photo is used on the site (empty photo = illustrated placeholder in the newspaper view).
   ===================================================================== */

window.PORTFOLIO = {
  name: "Sudhanva HP",
  firstName: "Sudhanva",
  role: "Application Engineer",
  company: "APMS.ai",
  location: "Bengaluru, India",
  email: "hpsudhanva2@gmail.com",
  photo: "",
  edition: "Bengaluru Edition",
  founded: "2026",

  // Empty url = link hidden
  links: [
    { label: "LinkedIn", url: "https://www.linkedin.com/in/sudhanvahp/" },
    { label: "GitHub",   url: "" },
    { label: "Résumé",   url: "" }
  ],

  ticker: [
    "Application Engineer at APMS.ai",
    "Published: Fusion-Net-RS, deep feature fusion for remote sensing",
    "Edge AI on NVIDIA Jetson with TensorRT",
    "Pneumonia detection from chest X-rays with deep learning",
    "B.E. Computer Science, Jyothy Institute of Technology",
    "Gameathon 5.0",
    "Today's forecast: clear skies, good shipping weather"
  ],

  hero: {
    eyebrow: "Special Portfolio Edition",
    tagline: "Trying to make ‘Hello World’ the new ‘abc.’",
    deck: "Software engineer at APMS.ai, focused on mobile app development, product understanding, AI and automation. I build systems that solve real-world problems with Flutter, FastAPI, computer vision and edge AI."
  },

  // Right-hand sidebar on the front page
  dispatch: [
    { label: "Currently",  text: "Application Engineer at APMS.ai" },
    { label: "Stack",      text: "Flutter · FastAPI · YOLO · TensorRT" },
    { label: "Speaks",     text: "Kannada, English, Hindi, Tamil, Telugu" },
    { label: "Status",     text: "Building things that work", live: true }
  ],

  about: {
    label: "The Story", page: "Page A2",
    title: "The Engineer Behind the Byline",
    deck: "One engineer. Mobile apps, edge AI, robots, and a habit of automating the boring parts.",
    paragraphs: [
      "I'm a software engineer focused on mobile app development, product understanding, AI and automation, and on building systems that solve real-world problems. At APMS.ai I build production-ready applications with Flutter, APIs, databases and backend systems.",
      "I've also worked on computer vision for real industrial applications using YOLO, TensorRT and edge AI, and on Unitree robots, combining software, perception and AI to build systems that interact with the physical world. As a research intern at CIIRC I used satellite imagery to study water quality at Bellandur Lake and urban encroachment on the Kanakapura elephant corridor.",
      "I keep evolving with AI and LLMs, using them to cut repetitive coding so more time goes to creative thinking, problem-solving and building better products. Before deciding what to build, I want to understand the product, the users and the problem."
    ],
    quote: "Understand the problem, automate what can be automated, and build things that actually work in the real world.",
    quoteBy: "Sudhanva HP, on the record",
    facts: [
      { year: "2021–25", text: "B.E. Computer Science Engineering, Jyothy Institute of Technology, Bengaluru" },
      { year: "2019–20", text: "Pre-university (PCMC), Sri Bhagawan Mahaveer Jain College" },
      { year: "2007–19", text: "School, BBUL Jain Vidyalaya" }
    ]
  },

  // Used by the 3D world: one building per stage
  education: [
    { id: "campus", period: "2021 – 2025", level: "B.E. Computer Science Engineering", org: "Jyothy Institute of Technology", place: "Bengaluru" },
    { id: "puc",    period: "2019 – 2020", level: "Pre-university · PCMC (Physics, Chemistry, Mathematics, Computer Science)", org: "Sri Bhagawan Mahaveer Jain College", place: "" },
    { id: "school", period: "2007 – 2019", level: "Schooling", org: "BBUL Jain Vidyalaya", place: "" }
  ],

  work: {
    label: "Selected Work", page: "Page A4",
    title: "Stories Worth Printing",
    // First project is the front-page feature. image: optional path, e.g. "assets/project1.jpg"
    projects: [
      {
        id: "apps",
        kicker: "Exclusive · Now at APMS.ai",
        title: "Production apps, built with Flutter and FastAPI",
        deck: "Production-ready mobile applications built end to end: Flutter front ends backed by APIs, databases and FastAPI services. The product, the users and the problem come first. The code comes after.",
        tags: ["Flutter", "FastAPI", "APIs", "Databases"],
        links: [],
        image: "", artWord: "Flutter", hue: 345
      },
      {
        id: "vision",
        kicker: "Field report · Edge AI",
        title: "Computer vision at the edge",
        deck: "Vision systems for real industrial applications, running YOLO models optimised with TensorRT on NVIDIA Jetson hardware.",
        tags: ["YOLOv8 / v11", "TensorRT", "NVIDIA Jetson"],
        links: [],
        image: "", artWord: "Vision", hue: 32
      },
      {
        id: "robotics",
        kicker: "Machines · Robotics",
        title: "Robots that meet the real world",
        deck: "Work on Unitree robots that combines software, perception and AI into systems that interact with the physical world.",
        tags: ["Unitree", "Perception", "AI"],
        links: [],
        image: "", artWord: "Robotics", hue: 200
      },
      {
        id: "bellandur",
        kicker: "Research desk · CIIRC",
        title: "Reading a lake's health from orbit",
        deck: "Satellite and ground-truth analysis of BOD, COD and pH at Bellandur Lake, working toward a model that spots chlorophyll reflection to estimate BOD. Plus a study of urban encroachment on the Kanakapura elephant corridor.",
        tags: ["Remote sensing", "Satellite imagery", "Research"],
        links: [],
        image: "", artWord: "Bellandur", hue: 140
      },
      {
        id: "pneumonia",
        kicker: "Health desk · Deep learning",
        title: "Pneumonia detection from chest X-rays",
        deck: "A deep learning project that reads chest X-ray images and flags pneumonia. Convolutional neural networks learn to tell healthy lungs from infected ones, so a screening result is ready in seconds.",
        tags: ["Deep learning", "CNN", "Medical imaging", "Computer vision"],
        links: [],
        image: "", artWord: "X-ray", hue: 190
      }
    ]
  },

  career: {
    label: "Career", page: "Page B1",
    title: "The Career Chronicles",
    roles: [
      {
        period: "Nov 2025 — Present", where: "Bengaluru · APMS.ai",
        role: "Application Engineer", org: "APMS.ai",
        summary: "Building production-ready mobile applications with Flutter and FastAPI, covering APIs, databases and backend systems."
      },
      {
        period: "Aug 2025 — Oct 2025", where: "Bengaluru · Internship",
        role: "Business Analyst Intern", org: "APMS.ai",
        summary: "Three months on the business side of APMS.ai before moving into engineering."
      },
      {
        period: "Oct 2024 — Jan 2025", where: "Bengaluru · CIIRC",
        role: "Project Team Lead", org: "Centre for Incubation, Innovation, Research and Consultancy",
        summary: "Led the CIIRC project team, running alongside the research internship."
      },
      {
        period: "Sep 2024 — Jan 2025", where: "Bengaluru · Internship",
        role: "Research Intern", org: "Centre for Incubation, Innovation, Research and Consultancy",
        summary: "Environmental research on Bellandur Lake and urbanization in Kanakapura: modelling water quality from satellite imagery and ground-truth data, and tracking encroachment on the elephant corridor."
      }
    ]
  },

  bulletin: {
    label: "Skills", page: "Page B2",
    title: "The Skills Bulletin",
    groups: [
      { name: "Apps & backend",     items: ["Flutter", "FastAPI", "APIs", "Databases", "Backend systems"] },
      { name: "AI & vision",        items: ["Computer Vision", "Deep Learning", "CNNs", "YOLOv8 / v11", "Edge AI", "NVIDIA Jetson", "TensorRT", "LLM-assisted development"] },
      { name: "Robotics & research", items: ["Unitree robots", "Remote sensing", "Satellite image analysis"] },
      { name: "Publication",        items: ["Fusion-Net-RS: deep feature fusion for remote sensing image classification on PatternNet"] },
      { name: "Certification",      items: ["Machine Learning"] },
      { name: "Honours",            items: ["Gameathon 5.0", "State-Level Kabaddi", "ASSET Exam", "Siriganada", "Pranathi Volunteering"] },
      { name: "Languages",          items: ["English", "Kannada", "Hindi", "Tamil", "Telugu"] }
    ]
  },

  classifieds: {
    label: "Classifieds", right: "Correspondence",
    kicker: "Wanted: real-world problems",
    title: "Have a story worth building?",
    quote: "Good ideas deserve more than a headline.",
    body: "An app to ship, a vision system to deploy, or a workflow begging to be automated? The desk reads every letter."
  },

  marquee: ["Let's build something", "Hello World is the new abc", "Built to work in the real world"]
};
