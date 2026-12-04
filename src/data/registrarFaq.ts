export const FAQ_OUT_OF_SCOPE_REPLY =
  'I can only answer questions about Registrar document requirements, pickup rules, account verification, and office hours. For other inquiries, contact the Office of the University Registrar directly.';

export const FAQ_QUICK_PROMPTS = [
  'What are the Registrar office hours?',
  'What do I need to bring for pickup?',
  'Can someone else pick up my document?',
  'What are the requirements for TOR?',
];

interface FaqRule {
  keywords: string[];
  answer: string;
}

const FAQ_RULES: FaqRule[] = [
  {
    keywords: ['hour', 'open', 'close', 'schedule', 'saturday', 'sunday', 'holiday', 'location', 'where', 'window'],
    answer:
      'Registrar office hours are Monday to Friday, 8:00 AM to 5:00 PM (no noon break), and Saturday, 8:00 AM to 12:00 PM for document pickup only. The office is located on the Ground Floor, Administration Building, Windows 1 to 4, and is closed on Sundays and holidays.',
  },
  {
    keywords: ['representative', 'someone else', 'authorize', 'authorization', 'parent', 'behalf'],
    answer:
      'An authorized representative may pick up your document by presenting a signed authorization letter from you, a photocopy of your valid ID, and the representative’s own valid government-issued ID.',
  },
  {
    keywords: ['pickup', 'pick up', 'claim', 'bring', 'ready', 'unclaimed', '90'],
    answer:
      'Wait until your DocTrack status shows "Ready for Pickup", then bring your valid university ID (or government-issued ID for alumni) and your DocTrack request reference code. Unclaimed documents are held for 90 calendar days.',
  },
  {
    keywords: ['tor', 'transcript'],
    answer:
      'Transcript of Records (TOR) requests require cleared library and accounting holds. Alumni must present one valid government-issued ID upon pickup. Standard processing is 2 to 3 business days.',
  },
  {
    keywords: ['cor', 'registration'],
    answer:
      'Certificate of Registration (COR) is available to currently enrolled students with validated enrollment for the active term. Standard processing is 1 business day.',
  },
  {
    keywords: ['diploma', 'lost', 'affidavit', 'graduate'],
    answer:
      'Diplomas are available to graduates whose academic clearance and graduation audit are complete. Re-issuance of a lost diploma requires a notarized Affidavit of Loss. Standard processing is 3 to 5 business days.',
  },
  {
    keywords: ['certification', 'good moral', 'enrollment', 'units'],
    answer:
      'For Certifications (Good Moral, Enrollment, Units Earned, or Graduation), specify the exact purpose on your DocTrack request form. Standard processing is 1 to 2 business days.',
  },
  {
    keywords: ['verify', 'verification', 'pending', 'roster', 'account'],
    answer:
      'New student accounts using an @university.edu.ph email are cross-checked against the official enrollment roster before document requests are enabled. If your account stays pending for more than 2 business days, visit Window 1 with your university ID.',
  },
];

export function matchLocalFaqFallback(question: string): string {
  const q = question.toLowerCase();
  for (const rule of FAQ_RULES) {
    if (rule.keywords.some((kw) => q.includes(kw))) {
      return rule.answer;
    }
  }
  return FAQ_OUT_OF_SCOPE_REPLY;
}
