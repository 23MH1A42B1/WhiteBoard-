import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useStore } from '../store/useStore';
import { Plus, Trash2, Clock, Layers, LogOut } from 'lucide-react';

function timeSince(dateStr) {
  const s = Math.floor((Date.now() - new Date(dateStr)) / 1000);
  if (s < 60) return 'Just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

const CARD_GRADIENTS = [
  'linear-gradient(135deg, #7c3aed22, #8b5cf644)',
  'linear-gradient(135deg, #db277722, #f472b644)',
  'linear-gradient(135deg, #0891b222, #38bdf844)',
  'linear-gradient(135deg, #05966922, #34d39944)',
  'linear-gradient(135deg, #d9780622, #fbbf2444)',
  'linear-gradient(135deg, #dc262622, #f8717144)',
];

export default function Dashboard() {
  const navigate = useNavigate();
  const { user, setUser } = useStore();
  const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';
  const [boards, setBoards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const fetchBoards = useCallback(async () => {
    try {
      const res = await axios.get(`${backendUrl}/api/boards`, { withCredentials: true });
      setBoards(res.data.boards || []);
    } catch { /* empty boards list */ }
    finally { setLoading(false); }
  }, [backendUrl]);

  useEffect(() => {
    axios.get(`${backendUrl}/api/auth/session`, { withCredentials: true })
      .then(res => { setUser(res.data.user); fetchBoards(); })
      .catch(() => navigate('/login'));
  }, [navigate, setUser, backendUrl, fetchBoards]);

  const handleCreate = async () => {
    setCreating(true);
    try {
      const res = await axios.post(`${backendUrl}/api/boards`, { name: 'Untitled Board' }, { withCredentials: true });
      navigate(`/board/${res.data.boardId}`);
    } catch { alert('Failed to create board.'); }
    finally { setCreating(false); }
  };

  const handleDelete = async (e, boardId) => {
    e.stopPropagation();
    if (!confirm('Delete this board? This cannot be undone.')) return;
    await axios.delete(`${backendUrl}/api/boards/${boardId}`, { withCredentials: true });
    setBoards(prev => prev.filter(b => b.boardId !== boardId));
  };

  return (
    <div className="dash-bg">
      {/* Header */}
      <header className="dash-header">
        <div className="dash-logo">
          <div className="wb-logo-icon" style={{ width: 30, height: 30, fontSize: 15 }}>W</div>
          <span style={{ fontWeight: 700, fontSize: 17 }}>WhiteBoard</span>
        </div>
        <div className="dash-user">
          {user && (
            <>
              <div className="dash-avatar">{(user.name || 'U').charAt(0).toUpperCase()}</div>
              <span className="dash-username">{user.name}</span>
            </>
          )}
          <button className="dash-logout" onClick={() => navigate('/login')} title="Sign out">
            <LogOut size={14} />
          </button>
        </div>
      </header>

      <main className="dash-main">
        {/* Page title */}
        <div className="dash-title-row">
          <div>
            <h1 className="dash-title">My Boards</h1>
            <p className="dash-subtitle">{loading ? 'Loading…' : `${boards.length} board${boards.length !== 1 ? 's' : ''}`}</p>
          </div>
          <button className="dash-create-btn" onClick={handleCreate} disabled={creating}>
            <Plus size={16} />
            {creating ? 'Creating…' : 'New Board'}
          </button>
        </div>

        {/* Boards grid */}
        <div className="dash-grid">
          {/* Create-new card */}
          <div className="dash-card dash-card--new" onClick={handleCreate}>
            <div className="dash-card-new-icon"><Plus size={28} /></div>
            <span className="dash-card-new-label">New Board</span>
          </div>

          {/* Board cards */}
          {boards.map((board, i) => (
            <div key={board.boardId} className="dash-card dash-card--board"
              onClick={() => navigate(`/board/${board.boardId}`)}>
              {/* Thumbnail */}
              <div className="dash-card-thumb" style={{ background: CARD_GRADIENTS[i % CARD_GRADIENTS.length] }}>
                <div className="dash-card-thumb-icon">
                  {board.objectCount > 0
                    ? <Layers size={28} style={{ color: 'white', opacity: 0.6 }} />
                    : <span style={{ fontSize: 28, opacity: 0.4 }}>∅</span>
                  }
                </div>
                <div className="dash-card-obj-count">
                  {board.objectCount} object{board.objectCount !== 1 ? 's' : ''}
                </div>
                <button className="dash-card-delete" onClick={e => handleDelete(e, board.boardId)} title="Delete board">
                  <Trash2 size={13} />
                </button>
              </div>
              {/* Footer */}
              <div className="dash-card-footer">
                <span className="dash-card-name">{board.name}</span>
                <span className="dash-card-time">
                  <Clock size={10} /> {timeSince(board.updatedAt)}
                </span>
              </div>
            </div>
          ))}
        </div>

        {!loading && boards.length === 0 && (
          <div className="dash-empty">
            <div className="dash-empty-icon">🎨</div>
            <p>No boards yet — create your first one!</p>
          </div>
        )}
      </main>
    </div>
  );
}
