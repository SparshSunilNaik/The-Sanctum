/**
 * Gentle prompts, offered only when asked for and never inserted on their
 * own. Nothing is scored or counted.
 */
export const PROMPTS = [
  'What did the light look like today?',
  'Something small that went right.',
  'A conversation you keep thinking about.',
  'What would you like to remember about this week?',
  'Where did your mind wander when it was quiet?',
  'Something you are looking forward to.',
  'A place you would like to be right now, and why.',
  'What are you carrying that you could set down?',
  'Describe a sound from today.',
  'Someone you are grateful for, and what they did.',
  'What surprised you lately?',
  'A question you do not have an answer to yet.',
  'The best thing you ate or drank today.',
  'What does rest look like for you this evening?',
  'Something you made, fixed or finished.',
  'A memory that came back unexpectedly.',
  'What you would tell yourself a year ago.',
  'A worry, written down so it can wait until morning.',
  'Three things you can see from where you are sitting.',
  'What felt like home today?',
];

export function randomPrompt(not?: string): string {
  const pool = PROMPTS.filter((p) => p !== not);
  return pool[Math.floor(Math.random() * pool.length)];
}
