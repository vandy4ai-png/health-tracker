// React Router needs these, and jsdom does not provide them.
const { TextDecoder, TextEncoder } = require('node:util')

global.TextEncoder = TextEncoder
global.TextDecoder = TextDecoder
