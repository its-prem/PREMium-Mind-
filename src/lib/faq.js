/** The questions of the Help page (src/pages/Help.jsx) and the FAQ data given to Google. Keep every answer true. */
export const FAQ = [
  [
    "Where can I get diploma notes and previous year question papers?",
    "The PREMium Mind store has notes, previous year question papers (PYQ) and important questions for Polytechnic (diploma) and Engineering students. Choose your category in the store, open a product and buy it once to read it any time from My Courses."
  ],
  [
    "Is the JUT diploma syllabus available here?",
    "Yes. The Syllabus page lists semester wise subjects and topics, and the official JUT syllabus PDFs (NEP) for each branch, read from the public folders linked on the JUT website."
  ],
  [
    "Where can I see the latest JUT notices?",
    "The Notices page shows the latest JUT notices such as exam form fill-up, timetables and results, with links to the original PDFs. You can also turn on notice alerts."
  ],
  [
    "Are there free tools for students?",
    "Yes. You can merge, split and compress PDFs, convert images to PDF, resize images and add a watermark, free of cost and without signing up."
  ],
  [
    "Is there a PREMium Mind Android app?",
    "Yes. Open the App download page to install the Android app and read your notes on your phone."
  ],
  [
    "Is PREMium Mind run by JUT?",
    "No. PREMium Mind is an independent study platform. JUT notices and syllabus files belong to Jharkhand University of Technology and are shown here for the convenience of students."
  ]
];

export const faqJsonLd = () =>
  JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  });
