import type { LandingCopy } from './vi'

const breathingCue = {
  kicker: 'A QUIET MOMENT',
  label: 'BREATHE SLOWLY',
  inhale: 'Inhale gently',
  exhale: 'Exhale softly',
  question: 'Find your calm.',
}

export const landingCopyEn: LandingCopy = {
  page: {
    skipLink: 'Skip to main content',
  },
  header: {
    navLabel: 'Main navigation',
    community: 'Community',
    journey: 'Journey',
    features: 'Features',
    risk: 'Reading results',
    help: 'I need help now',
    login: 'Log in',
    register: 'Start for free',
    opening: 'Opening your space…',
    openMenu: 'Open menu',
    closeMenu: 'Close menu',
    adminWorkspace: 'Go to admin',
    specialistWorkspace: 'Go to specialist area',
    userWorkspace: 'Go to your space',
  },
  hero: {
    topics: [
      {
        label: 'Anxiety',
        eyebrow: 'Listening to what is going on',
        title: 'Are you\ndoing okay?',
        description:
          'Notice how you feel and find the right support when you need it.',
      },
      {
        label: 'Self-worth',
        eyebrow: 'You are still enough',
        title: 'Be gentler with yourself.',
        description:
          'Write down how you feel, see your progress and build self-compassion day by day.',
      },
      {
        label: 'Relationships',
        eyebrow: 'Connecting through understanding',
        title: 'Know yourself, feel closer.',
        description:
          'Name what is hard to say, and browse specialists by the area you care about when you want someone with you.',
      },
      {
        label: 'Stress',
        eyebrow: 'Slow down for a moment',
        title: 'Find room to breathe again.',
        description:
          'Short exercises and self-care resources help you come back to the present.',
      },
      {
        label: 'Trauma',
        eyebrow: 'A private space',
        title: 'You are not alone in this.',
        description:
          'MentalBridge helps you look at what you are going through and see your next options for support.',
      },
      {
        label: 'Burnout',
        eyebrow: 'Listening to body and mind',
        title: 'Rest is progress too.',
        description:
          'Track small changes to notice when you need to slow down and get support.',
      },
    ],
    topicsLabel: 'Choose a topic you care about',
    start: 'Start free screening',
    journeyLink: 'See 14 days with Mầm',
    trustLabel: 'About the platform',
    trust: [
      { value: 'PHQ-9', label: 'screens your last 14 days' },
      { value: 'Your pace', label: 'use it when you need it' },
      { value: 'Anonymous', label: 'when you want privacy' },
    ],
  },
  showcase: {
    eyebrow: 'What you will experience',
    title: 'Understand and care for yourself.',
    intro:
      'Not a cold questionnaire. MentalBridge chats with you, listens to your journal and quietly follows along to suggest the right thing at the right time, from a short breathing exercise to a real specialist.',
    streakBadgeTitle: '7 days in a row',
    streakBadgeValue: 'Journal written',
    scoreBadgeTitle: 'PHQ-9 score',
    scoreBadgeValue: 'Tracked over time',
    chatLabel: 'Chat with AI',
    chatQuestion: 'How are you feeling today?',
    chatAnswer: 'Pretty tired. I have not slept well for a few days.',
    chatReply:
      'Thank you for sharing. How about a 3-minute breathing exercise before bed?',
    signalsLabel: 'Signals being noticed',
    signals: ['Poor sleep', 'Stress'],
    suggestionLabel: 'A gentle suggestion',
    suggestion: '3-minute breathing before bed',
    journalLabel: 'Mood journal',
    journalStreak: '🔥 7-day journaling streak',
    changeLabel: 'Seeing small changes',
    habitLabel: 'A habit that fits',
    habit: 'Write 2 lines, know yourself better',
    resultLabel: 'Screening result',
    levelLabel: 'Current PHQ-9 level',
    level: 'Mild',
    nextStepLabel: 'Next step',
    currentLevelLabel: 'Current level',
    nextStep: 'Keep checking in with MentalBridge',
    values: [
      {
        title: 'You write, we listen',
        text: 'Just a few journal lines a day. No need to be "correct" or perfect.',
      },
      {
        title: 'AI that hears the unsaid',
        text: 'Language technology picks up the feelings behind your words.',
      },
      {
        title: 'The right person, in time',
        text: 'When you need it, you are matched with a suitable specialist, without an open-ended wait.',
      },
    ],
  },
  barriers: {
    eyebrow: 'Why we exist',
    title: 'Not illness. The first step is hardest.',
    intro:
      'Many people live with anxiety, poor sleep and lasting tiredness but never look for support. Not because they do not need it, but because the way there was never clear.',
    mind: {
      tag: 'Mind',
      title: 'Hard to admit',
      text: 'Fear of being judged keeps many people silent, even with those closest to them.',
    },
    awareness: {
      tag: 'Awareness',
      title: 'No words for the feeling',
      text: 'Tired, anxious, sleepless, but unsure whether it is a sign of something that needs attention.',
    },
    access: {
      tag: 'Access',
      title: 'Not knowing where to start',
      text: 'Who to see, how to book, and whether it is "serious enough" yet to see a specialist.',
    },
  },
  journey: {
    companion: 'Mầm, your companion',
    eyebrow: 'Your journey on MentalBridge',
    title: '14 days with Mầm.',
    intro:
      'When you do not know what is wrong and have no energy to work it out alone, Mầm goes with you step by step: see where you are, do one small thing a day, and meet a specialist when you need one.',
    start: 'Take 5 minutes to check in',
    steps: [
      {
        title: 'Understand yourself in 5 minutes',
        text: 'Two standard screenings, PHQ-9 and GAD-7. Mầm explains the results in everyday words.',
      },
      {
        title: 'Choose what you want to ease',
        text: 'Sleep, study pressure or loneliness. The next 14 days are built around it.',
      },
      {
        title: 'One small thing a day with Mầm',
        text: "Mầm follows up on yesterday's promise, stays with you on bad days and never blames you for missing one.",
      },
      {
        title: 'Day 14, see your own change',
        text: 'Looking back shows what seems to help you. If you need more, there are real specialists.',
      },
    ],
  },
  features: {
    eyebrow: 'Inside MentalBridge',
    title: 'Every tool you need, in one quiet place.',
    listLabel: 'MentalBridge tools',
    journalImageAlt: 'Illustration of writing a mood journal',
    services: [
      {
        number: '01',
        title: 'Mood journal',
        description:
          'Write what you are going through each day. It is private and does not need to be polished.',
        note: 'A private space to hear yourself',
      },
      {
        number: '02',
        title: 'Screening',
        description:
          'PHQ-9 and GAD-7 help you look back at signs of depression and anxiety over the last 14 days.',
        note: 'Understand it before you act',
      },
      {
        number: '03',
        title: 'Browse specialists',
        description:
          'Learn about specialists by the area you care about and choose who you want to talk to.',
        note: 'Choose based on your own needs',
      },
      {
        number: '04',
        title: 'Online chat',
        description: 'Talk directly with a specialist in a private chat space.',
        note: 'A focused, private talk',
      },
      {
        number: '05',
        title: 'Self-care resources',
        description:
          'Breathing, meditation and gentle guides for days when you need to slow down.',
        note: 'Small daily practices',
      },
      {
        number: '06',
        title: 'Progress tracking',
        description:
          'Mood charts and scores over time, so you can see your own journey clearly.',
        note: 'Change, without judgment',
      },
    ],
    screening: {
      label:
        'Illustration of the path from answering PHQ-9 to seeing the screening result',
      title: 'PHQ-9 screening',
      subtitle: 'UNDERSTAND THE SIGNALS BEFORE YOUR NEXT STEP',
      form: 'PHQ-9 · VI-VN',
      formNote: '9 questions in Vietnamese',
      result: 'RESULT',
      resultNote: 'Score and screening level',
      clearResult: 'A CLEAR RESULT',
      clearResultNote: 'An easy-to-read score',
      understand: 'See the signs',
      understandNote: 'to choose your next step',
      screening: 'Screening',
      notDiagnosis: 'Not a diagnosis',
      review: 'Look back later',
    },
  },
  riskLevels: {
    eyebrow: 'What a result can tell you',
    title: 'After PHQ-9: three things to know.',
    score: {
      tag: 'Score',
      title: 'Symptom screening',
      text: 'Your nine answers are added up and compared with the PHQ-9 score ranges.',
      points: [
        'Scores range from 0 to 27',
        'The result is confirmed before it is shown',
      ],
    },
    safety: {
      tag: 'Safety item',
      title: 'Separate from the total',
      text: 'Your answer to item 9 is reviewed on its own and does not by itself change your PHQ-9 total score range.',
      points: [
        'No guessing about intent or urgency',
        'No one else is contacted automatically',
        'How it was assessed is saved with the result',
      ],
    },
    limits: {
      tag: 'Limits',
      title: 'Honest about gaps',
      text: 'If a support feature is not ready, we clearly say it is not available yet.',
      points: [
        'No made-up advice or resources',
        'No promise of emergency response or 24/7 monitoring',
        'Your result is never locked behind a paid plan',
      ],
    },
  },
  cta: {
    title: 'The first step can be small.',
    text: 'A short questionnaire takes just a few minutes. MentalBridge will be with you from there.',
    start: 'Start free screening',
  },
  footer: {
    tagline:
      'A bridge to screening tools and support resources, in a gentle and private way.',
    product: 'Product',
    screening: 'PHQ-9 screening',
    journal: 'Mood journal',
    specialists: 'Talk to a specialist',
    selfCare: 'Self-care resources',
    about: 'About us',
    story: 'Our story',
    team: 'Our specialists',
    security: 'Security and privacy',
    supportResources: 'Support resources',
    important: 'Important information',
    scope: 'Scope of service',
    privacy: 'Privacy',
    contact: 'Contact',
    disclaimer:
      '© 2026 MentalBridge. This is a screening tool, not a substitute for medical diagnosis.',
    status: 'In active development by Vũ Hữu Nguyên Khôi.',
  },
  preloader: {
    label: 'A quiet breathing moment with MentalBridge',
    skip: 'Skip',
    first: breathingCue,
    second: breathingCue,
  },
  crisis: {
    open: 'Open urgent support',
    trigger: 'Need help now',
    backdrop: 'Close by tapping outside the support panel',
    panel: 'Urgent support panel',
    eyebrow: 'Support now',
    title: 'You are not alone',
    intro: 'These support numbers are always here so you can call right away.',
    close: 'Close the urgent support panel',
    contactsLabel: 'Support phone numbers',
    contactNames: {
      'national-emergency': 'National emergency hotline (Vietnam)',
      'medical-emergency': 'Medical emergency (Vietnam)',
    },
    call: 'Call',
    callLabel: 'Call {name} at {phone}',
    linksLabel: 'Other support options',
    directory: 'Find a place near you',
    exercises: 'Grounding exercises',
    footer:
      'You do not need to sign in or fill in a form to call a hotline. This information is always available.',
  },
}
