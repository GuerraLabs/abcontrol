/** Longest question the bot takes, in characters; a chat app message, not a document. */
export const MAX_BOT_QUESTION_LENGTH = 1000

/** Longest earlier message sent back with a new question. */
export const MAX_BOT_HISTORY_MESSAGE_LENGTH = 4000

/** How many earlier messages, both sides counted, go with each question. */
export const BOT_HISTORY_MESSAGES = 12

/** Parts handed to the model per search. */
export const BOT_SEARCH_LIMIT = 20
