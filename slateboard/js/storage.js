// SlateBoard Storage & Supabase RPC Adapter
const SlateStorage = (() => {
  const SUPABASE_URL = "https://fywlcirgbhsawxdskklw.supabase.co";
  const SUPABASE_CLIENT_KEY = "sb_publishable_wdMVOO0gaeYjlQ7JDmaMuA_oluVurKt";

  const SESSION_KEY = "slateboard_session_v1";
  const THEME_KEY = "slateboard_theme_v1";

  function assertConfigured() {
    if (
      !SUPABASE_URL ||
      SUPABASE_URL.includes("YOUR_PROJECT_ID") ||
      !SUPABASE_CLIENT_KEY ||
      SUPABASE_CLIENT_KEY.includes("YOUR_SUPABASE")
    ) {
      throw new Error("Configure SUPABASE_URL and SUPABASE_CLIENT_KEY in js/storage.js.");
    }
  }

  async function rpc(fnName, params = {}) {
    assertConfigured();
    const res = await fetch(`${SUPABASE_URL.replace(/\/+$/, "")}/rest/v1/rpc/${fnName}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_CLIENT_KEY,
        Authorization: `Bearer ${SUPABASE_CLIENT_KEY}`
      },
      body: JSON.stringify(params)
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Supabase RPC error (${res.status}): ${errText}`);
    }

    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  function hashString(input) {
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < input.length; i++) {
      const ch = input.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }

  function getSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.creatorId && parsed.displayName) {
          return parsed;
        }
      }
    } catch (_) {}

    const guestId = "guest_" + Math.random().toString(36).slice(2, 10);
    const guestSession = {
      creatorId: guestId,
      displayName: "Guest Creator"
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(guestSession));
    return guestSession;
  }

  function setSession(displayName, passkey) {
    const cleanName = (displayName || "").trim() || "Creator";
    const cleanPass = (passkey || "").trim();
    const creatorId = "creator_" + hashString(`${cleanName.toLowerCase()}::${cleanPass}`);
    const session = { creatorId, displayName: cleanName };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
    return getSession();
  }

  function getTheme() {
    return localStorage.getItem(THEME_KEY) || "light";
  }

  function setTheme(theme) {
    const valid = theme === "dark" ? "dark" : "light";
    localStorage.setItem(THEME_KEY, valid);
    document.documentElement.setAttribute("data-theme", valid);
    return valid;
  }

  async function getCreatorBoards() {
    const session = getSession();
    const rows = await rpc("get_creator_boards", { p_owner_id: session.creatorId });
    return Array.isArray(rows) ? rows : [];
  }

  async function getBoardDetail(boardId, password = "") {
    const session = getSession();
    return rpc("get_board_detail", {
      p_board_id: boardId,
      p_requester_id: session.creatorId,
      p_password: password || ""
    });
  }

  async function saveBoard(board) {
    const session = getSession();
    return rpc("upsert_board_secure", {
      p_id: board.id,
      p_title: board.title,
      p_description: board.description || "",
      p_owner_id: session.creatorId,
      p_owner_name: session.displayName,
      p_visibility: board.visibility || "public",
      p_password: board.password !== undefined ? board.password : "",
      p_archived: Boolean(board.archived),
      p_created_at: board.createdAt || Date.now()
    });
  }

  async function deleteBoard(boardId) {
    const session = getSession();
    return rpc("delete_board_secure", {
      p_board_id: boardId,
      p_owner_id: session.creatorId
    });
  }

  async function addPost(boardId, post) {
    return rpc("add_post_secure", {
      p_id: post.id,
      p_board_id: boardId,
      p_title: post.title,
      p_type: post.type,
      p_url: post.url || "",
      p_body: post.body || "",
      p_author_name: post.authorName,
      p_author_id: post.authorId,
      p_pinned: Boolean(post.pinned),
      p_created_at: post.createdAt || Date.now()
    });
  }

  async function updatePost(boardId, post) {
    const session = getSession();
    return rpc("update_post_secure", {
      p_board_id: boardId,
      p_post_id: post.id,
      p_actor_id: session.creatorId,
      p_title: post.title,
      p_type: post.type,
      p_url: post.url || "",
      p_body: post.body || "",
      p_pinned: Boolean(post.pinned)
    });
  }

  async function managePost(boardId, postId, action) {
    const session = getSession();
    return rpc("manage_post_secure", {
      p_board_id: boardId,
      p_post_id: postId,
      p_owner_id: session.creatorId,
      p_action: action
    });
  }

  async function addComment(postId, comment) {
    return rpc("add_comment_secure", {
      p_id: comment.id,
      p_post_id: postId,
      p_author_name: comment.authorName,
      p_text: comment.text,
      p_created_at: comment.createdAt || Date.now()
    });
  }

  return {
    SUPABASE_URL,
    getSession,
    setSession,
    clearSession,
    getTheme,
    setTheme,
    getCreatorBoards,
    getBoardDetail,
    saveBoard,
    deleteBoard,
    addPost,
    updatePost,
    managePost,
    addComment
  };
})();