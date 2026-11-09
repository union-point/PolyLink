import common from './catalogs/en/common.js';
import auth from './catalogs/en/auth.js';
import enrollment from './catalogs/en/enrollment.js';
import profile from './catalogs/en/profile.js';
import publicProfile from './catalogs/en/publicProfile.js';
import search from './catalogs/en/search.js';
import settings from './catalogs/en/settings.js';
import chat from './catalogs/en/chat.js';
import posts from './catalogs/en/posts.js';
import forum from './catalogs/en/forum.js';

export default { ...common, ...auth, ...enrollment, ...profile, ...publicProfile, ...search, ...settings, ...chat, ...posts, ...forum };
