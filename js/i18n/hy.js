import common from './catalogs/hy/common.js';
import auth from './catalogs/hy/auth.js';
import enrollment from './catalogs/hy/enrollment.js';
import profile from './catalogs/hy/profile.js';
import publicProfile from './catalogs/hy/publicProfile.js';
import search from './catalogs/hy/search.js';
import settings from './catalogs/hy/settings.js';
import chat from './catalogs/hy/chat.js';
import posts from './catalogs/hy/posts.js';
import forum from './catalogs/hy/forum.js';

export default { ...common, ...auth, ...enrollment, ...profile, ...publicProfile, ...search, ...settings, ...chat, ...posts, ...forum };
