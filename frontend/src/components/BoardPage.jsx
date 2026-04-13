import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { fabric } from 'fabric';
import { socket } from '../socket';
import { useStore } from '../store/useStore';
import {
  MousePointer2, Pen, Square, Circle, Type,
  Undo2, Redo2, Trash2, Save, Share2, Download,
  ZoomIn, ZoomOut, Eraser, Minus, MoveLeft, ImagePlus,
  LayoutDashboard, Wifi, WifiOff
} from 'lucide-react';

const AVATAR_COLORS = ['#7c3aed', '#db2777', '#0891b2', '#059669', '#d97706', '#dc2626'];
const QUICK_COLORS = ['#000000', '#ffffff', '#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6'];

function Toast({ message, type = 'success', onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 1200);
    return () => clearTimeout(t);
  }, [onClose]);
  return <div className={`wb-toast wb-toast--${type}`}>{message}</div>;
}

export default function BoardPage() {
  const { boardId } = useParams();
  const navigate = useNavigate();
  const { user, setUser, activeTool, setActiveTool } = useStore();
  const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';

  const canvasRef = useRef(null);
  const fabricCanvas = useRef(null);
  const wrapperRef = useRef(null);
  const fileInputRef = useRef(null);
  const autosaveTimer = useRef(null);

  const [users, setUsers] = useState([]);
  const [cursors, setCursors] = useState({});
  const [color, setColor] = useState('#000000');
  const [brushSize, setBrushSize] = useState(4);
  const [opacity, setOpacity] = useState(100);
  const [saving, setSaving] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [toast, setToast] = useState(null);
  const [boardName, setBoardName] = useState('Untitled Board');
  const [editingName, setEditingName] = useState(false);
  const [connected, setConnected] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [pointerPos, setPointerPos] = useState({ x: 0, y: 0 });
  const [selectionInfo, setSelectionInfo] = useState(null);
  const [, forceUpdate] = useState(0);

  const history = useRef([]);
  const redoStack = useRef([]);
  const isUndoRedoActive = useRef(false);
  const isSyncing = useRef(false);

  const activeToolRef = useRef(activeTool);
  const colorRef = useRef(color);
  const brushSizeRef = useRef(brushSize);
  const opacityRef = useRef(opacity);
  const boardNameRef = useRef(boardName);

  useEffect(() => { activeToolRef.current = activeTool; }, [activeTool]);
  useEffect(() => { colorRef.current = color; }, [color]);
  useEffect(() => { brushSizeRef.current = brushSize; }, [brushSize]);
  useEffect(() => { opacityRef.current = opacity; }, [opacity]);
  useEffect(() => { boardNameRef.current = boardName; }, [boardName]);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
  }, []);

  // ─── Init ────────────────────────────────────────────────────────
  useEffect(() => {
    let unmounted = false;
    const init = async () => {
      try {
        let currentUser = user;
        if (!currentUser) {
          const res = await axios.get(`${backendUrl}/api/auth/session`, { withCredentials: true });
          currentUser = res.data.user;
          if (unmounted) return;
          setUser(currentUser);
        }
        const boardRes = await axios.get(`${backendUrl}/api/boards/${boardId}`, { withCredentials: true });
        const { objects, name } = boardRes.data;
        setBoardName(name || 'Untitled Board');

        if (fabricCanvas.current && objects && objects.length > 0) {
          isSyncing.current = true;
          fabricCanvas.current.loadFromJSON({ objects }, () => {
            fabricCanvas.current.renderAll();
            history.current = [fabricCanvas.current.toJSON()];
            isSyncing.current = false;
          });
        }
        if (!socket.connected) socket.connect();
        socket.emit('joinRoom', { boardId });
        setConnected(true);
      } catch (err) {
        console.error(err);
        if (!unmounted) navigate('/login');
      }
    };
    init();
    return () => { unmounted = true; socket.disconnect(); };
  }, [boardId, navigate, setUser, user, backendUrl]);

  // ─── Canvas setup ─────────────────────────────────────────────────
  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    const canvas = new fabric.Canvas(canvasRef.current, {
      width: wrapper.clientWidth,
      height: wrapper.clientHeight,
      backgroundColor: 'transparent',
      isDrawingMode: false,
    });
    fabricCanvas.current = canvas;
    canvas.freeDrawingBrush.color = colorRef.current;
    canvas.freeDrawingBrush.width = brushSizeRef.current;

    window.getCanvasAsJSON = () => canvas.toJSON();
    history.current = [canvas.toJSON()];

    const saveState = () => {
      if (!isUndoRedoActive.current && !isSyncing.current) {
        const json = canvas.toJSON();
        history.current.push(json);
        redoStack.current = [];
        forceUpdate(n => n + 1);
        socket.emit('canvasSync', { objects: json.objects });
      }
    };

    canvas.on('path:created', (opt) => {
      saveState();
      if (!isSyncing.current) socket.emit('draw', { path: opt.path.toJSON() });
    });
    canvas.on('object:modified', saveState);

    canvas.on('mouse:move', (opt) => {
      const p = canvas.getPointer(opt.e);
      setPointerPos({ x: Math.round(p.x), y: Math.round(p.y) });
      socket.emit('cursorMove', { x: p.x, y: p.y });
    });

    canvas.on('selection:created', (opt) => setSelectionInfo(opt.selected.length === 1 ? opt.selected[0].type : `${opt.selected.length} items`));
    canvas.on('selection:updated', (opt) => setSelectionInfo(opt.selected.length === 1 ? opt.selected[0].type : `${opt.selected.length} items`));
    canvas.on('selection:cleared', () => setSelectionInfo(null));

    // ── Shape drawing (rect / circle / line / arrow) ──
    let isDown = false, shapeStart = null, activeShape = null, activeLine = null, activeArrow = null;

    canvas.on('mouse:down', (opt) => {
      const tool = activeToolRef.current;
      if (!['rectangle', 'circle', 'line', 'arrow', 'text'].includes(tool)) return;
      canvas.selection = false;
      shapeStart = canvas.getPointer(opt.e);
      const strokeColor = colorRef.current;
      const fillColor = 'transparent'; // Use transparent fill instead of solid for shapes so they don't block the canvas

      if (tool === 'text') {
        const text = new fabric.IText('Type here...', {
          left: shapeStart.x, top: shapeStart.y,
          fontSize: Math.max(16, brushSizeRef.current * 4),
          fill: strokeColor,
          fontFamily: 'Inter, sans-serif',
        });
        canvas.add(text);
        canvas.setActiveObject(text);
        text.enterEditing();
        text.selectAll();
        canvas.renderAll();
        // Return early so we don't start dragging a shape
        return;
      }

      isDown = true;
      if (tool === 'rectangle') {
        activeShape = new fabric.Rect({ left: shapeStart.x, top: shapeStart.y, width: 0, height: 0, fill: fillColor, stroke: strokeColor, strokeWidth: brushSizeRef.current || 2, selectable: false });
        canvas.add(activeShape);
      } else if (tool === 'circle') {
        activeShape = new fabric.Ellipse({ left: shapeStart.x, top: shapeStart.y, rx: 0, ry: 0, fill: fillColor, stroke: strokeColor, strokeWidth: brushSizeRef.current || 2, selectable: false });
        canvas.add(activeShape);
      } else if (tool === 'line' || tool === 'arrow') {
        activeLine = new fabric.Line([shapeStart.x, shapeStart.y, shapeStart.x, shapeStart.y], { stroke: strokeColor, strokeWidth: brushSizeRef.current || 2, selectable: false, evented: false });
        activeLine._isArrow = tool === 'arrow';
        canvas.add(activeLine);
      }
    });

    canvas.on('mouse:move', (opt) => {
      if (!isDown) return;
      const ptr = canvas.getPointer(opt.e);
      if (activeShape) {
        const w = ptr.x - shapeStart.x;
        const h = ptr.y - shapeStart.y;
        if (activeShape.type === 'rect') {
          activeShape.set({ width: Math.abs(w), height: Math.abs(h), left: w < 0 ? ptr.x : shapeStart.x, top: h < 0 ? ptr.y : shapeStart.y });
        } else if (activeShape.type === 'ellipse') {
          activeShape.set({ rx: Math.abs(w) / 2, ry: Math.abs(h) / 2, left: w < 0 ? ptr.x : shapeStart.x, top: h < 0 ? ptr.y : shapeStart.y });
        }
      } else if (activeLine) {
        activeLine.set({ x2: ptr.x, y2: ptr.y });
      }
      canvas.renderAll();
    });

    canvas.on('mouse:up', (opt) => {
      if (!isDown) return;
      isDown = false;

      if (activeShape) {
        activeShape.set({ selectable: true });
        canvas.setActiveObject(activeShape);
        saveState();
        activeShape = null;
      }

      if (activeLine) {
        // Add arrowhead for arrow tool
        if (activeLine._isArrow) {
          const x1 = activeLine.x1, y1 = activeLine.y1, x2 = activeLine.x2, y2 = activeLine.y2;
          const angle = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
          const arrowHead = new fabric.Triangle({
            left: x2, top: y2, angle: angle + 90,
            width: 12 + (brushSizeRef.current * 2), height: 16 + (brushSizeRef.current * 2), fill: activeLine.stroke,
            originX: 'center', originY: 'center', selectable: false
          });
          canvas.add(arrowHead);
        }
        activeLine.set({ selectable: true });
        canvas.renderAll();
        saveState();
        activeLine = null;
      }
    });

    // ── Text tool handled in mouse:down ──

    // ── Keyboard shortcuts ──
    const handleKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.contentEditable === 'true') return;
      const map = { v: 'select', V: 'select', p: 'pen', P: 'pen', e: 'eraser', E: 'eraser', r: 'rectangle', R: 'rectangle', c: 'circle', C: 'circle', l: 'line', L: 'line', a: 'arrow', A: 'arrow', t: 'text', T: 'text' };
      if (map[e.key]) setActiveTool(map[e.key]);
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); handleUndoRef.current(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'y') { e.preventDefault(); handleRedoRef.current(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); handleSaveRef.current(); }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const objs = canvas.getActiveObjects();
        if (objs.length) { objs.forEach(o => canvas.remove(o)); canvas.discardActiveObject(); canvas.renderAll(); saveState(); }
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    // ── Drag & drop images ──
    const handleDrop = (e) => {
      e.preventDefault();
      const file = e.dataTransfer?.files?.[0];
      if (!file || !file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        fabric.Image.fromURL(ev.target.result, (img) => {
          const max = Math.min(canvas.width, canvas.height) * 0.5;
          if (img.width > max) { img.scaleToWidth(max); }
          img.set({ left: 80, top: 80, selectable: true });
          canvas.add(img);
          canvas.setActiveObject(img);
          canvas.renderAll();
          saveState();
        });
      };
      reader.readAsDataURL(file);
    };
    const handleDragOver = (e) => e.preventDefault();
    wrapper.addEventListener('drop', handleDrop);
    wrapper.addEventListener('dragover', handleDragOver);

    const ro = new ResizeObserver(() => {
      canvas.setWidth(wrapper.clientWidth);
      canvas.setHeight(wrapper.clientHeight);
      canvas.renderAll();
    });
    ro.observe(wrapper);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      wrapper.removeEventListener('drop', handleDrop);
      wrapper.removeEventListener('dragover', handleDragOver);
      ro.disconnect();
      canvas.dispose();
    };
  }, []); // eslint-disable-line

  const handleUndoRef = useRef(() => {});
  const handleRedoRef = useRef(() => {});
  const handleSaveRef = useRef(() => {});

  // ─── Sync tool → canvas ──────────────────────────────────────────
  useEffect(() => {
    const canvas = fabricCanvas.current;
    if (!canvas) return;
    const isPen = activeTool === 'pen';
    const isEraser = activeTool === 'eraser';
    canvas.isDrawingMode = isPen || isEraser;
    if (isPen) {
      canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
      canvas.freeDrawingBrush.color = color;
      canvas.freeDrawingBrush.width = brushSize;
    } else if (isEraser) {
      canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
      canvas.freeDrawingBrush.color = '#ffffff';
      canvas.freeDrawingBrush.width = brushSize * 3;
    }
    canvas.selection = activeTool === 'select';
    canvas.defaultCursor = ['rectangle', 'circle', 'line', 'arrow'].includes(activeTool) ? 'crosshair' : activeTool === 'text' ? 'text' : 'default';
  }, [activeTool, color, brushSize]);

  // ─── Socket events ───────────────────────────────────────────────
  useEffect(() => {
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onRoomUsers = (data) => setUsers(data.users || []);
    const onCursorUpdate = (data) => setCursors(prev => ({ ...prev, [data.userId]: { x: data.x, y: data.y, name: data.name } }));

    const onDrawUpdate = (data) => {
      const canvas = fabricCanvas.current;
      if (!canvas) return;
      isSyncing.current = true;
      fabric.util.enlivensObjects([data.path], (objs) => {
        objs.forEach(o => canvas.add(o));
        canvas.renderAll();
        isSyncing.current = false;
      });
    };

    const onObjectAdded = (data) => {
      const canvas = fabricCanvas.current;
      if (!canvas) return;
      isSyncing.current = true;
      let obj;
      if (data.type === 'rectangle') obj = new fabric.Rect({ left: data.x, top: data.y, width: data.width, height: data.height, fill: data.fill, stroke: data.stroke, strokeWidth: 2 });
      else if (data.type === 'circle') obj = new fabric.Ellipse({ left: data.x, top: data.y, rx: data.rx, ry: data.ry, fill: data.fill, stroke: data.stroke, strokeWidth: 2 });
      if (obj) { canvas.add(obj); canvas.renderAll(); }
      isSyncing.current = false;
    };

    const onCanvasSync = (data) => {
      const canvas = fabricCanvas.current;
      if (!canvas || !data.objects) return;
      isSyncing.current = true;
      canvas.loadFromJSON({ objects: data.objects }, () => { canvas.renderAll(); isSyncing.current = false; });
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('roomUsers', onRoomUsers);
    socket.on('cursorUpdate', onCursorUpdate);
    socket.on('drawUpdate', onDrawUpdate);
    socket.on('objectAdded', onObjectAdded);
    socket.on('canvasSync', onCanvasSync);
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('roomUsers', onRoomUsers);
      socket.off('cursorUpdate', onCursorUpdate);
      socket.off('drawUpdate', onDrawUpdate);
      socket.off('objectAdded', onObjectAdded);
      socket.off('canvasSync', onCanvasSync);
    };
  }, []);

  // ─── Actions ─────────────────────────────────────────────────────
  const handleUndo = useCallback(() => {
    if (history.current.length <= 1) return;
    isUndoRedoActive.current = true;
    const cur = history.current.pop();
    redoStack.current.push(cur);
    const prev = history.current[history.current.length - 1];
    isSyncing.current = true;
    fabricCanvas.current.loadFromJSON(prev, () => {
      fabricCanvas.current.renderAll();
      isSyncing.current = false; isUndoRedoActive.current = false;
      forceUpdate(n => n + 1);
      socket.emit('canvasSync', { objects: prev.objects });
    });
  }, []);

  const handleRedo = useCallback(() => {
    if (redoStack.current.length === 0) return;
    isUndoRedoActive.current = true;
    const next = redoStack.current.pop();
    history.current.push(next);
    isSyncing.current = true;
    fabricCanvas.current.loadFromJSON(next, () => {
      fabricCanvas.current.renderAll();
      isSyncing.current = false; isUndoRedoActive.current = false;
      forceUpdate(n => n + 1);
      socket.emit('canvasSync', { objects: next.objects });
    });
  }, []);

  useEffect(() => { handleUndoRef.current = handleUndo; }, [handleUndo]);
  useEffect(() => { handleRedoRef.current = handleRedo; }, [handleRedo]);

  const handleSave = useCallback(async (silent = false) => {
    const canvas = fabricCanvas.current;
    if (!canvas) return;
    setSaving(true);
    try {
      const objects = canvas.toJSON().objects || [];
      await axios.post(`${backendUrl}/api/boards/${boardId}`, { objects, name: boardNameRef.current }, { withCredentials: true });
      if (!silent) showToast('Board saved!');
    } catch { if (!silent) showToast('Failed to save', 'error'); }
    finally { setSaving(false); }
  }, [backendUrl, boardId, showToast]);

  useEffect(() => { handleSaveRef.current = handleSave; }, [handleSave]);

  // ─── Autosave every 30s ─────────────────────────────────────────
  useEffect(() => {
    autosaveTimer.current = setInterval(() => {
      handleSaveRef.current(true); // silent autosave
    }, 30000);
    return () => clearInterval(autosaveTimer.current);
  }, []);

  const handleClear = useCallback(() => {
    const canvas = fabricCanvas.current;
    if (!canvas) return;
    canvas.clear();
    canvas.setBackgroundColor('transparent', () => canvas.renderAll());
    history.current.push(canvas.toJSON());
    redoStack.current = [];
    forceUpdate(n => n + 1);
    socket.emit('canvasSync', { objects: [] });
    showToast('Canvas cleared');
  }, [showToast]);

  const handleExportPNG = useCallback(() => {
    const canvas = fabricCanvas.current;
    if (!canvas) return;
    const orig = canvas.backgroundColor;
    canvas.setBackgroundColor('#ffffff', () => {
      const dataURL = canvas.toDataURL({ format: 'png', multiplier: 2 });
      canvas.setBackgroundColor(orig, () => canvas.renderAll());
      const a = document.createElement('a');
      a.href = dataURL; a.download = `whiteboard-${boardId.slice(0, 8)}.png`;
      a.click();
    });
    showToast('PNG exported!');
  }, [boardId, showToast]);

  const handleShare = useCallback(() => {
    navigator.clipboard.writeText(window.location.href).then(() => showToast('Board URL copied!'));
  }, [showToast]);

  const applyZoom = useCallback((z) => {
    const canvas = fabricCanvas.current;
    if (!canvas) return;
    const clamped = Math.min(Math.max(z, 25), 300) / 100;
    canvas.setZoom(clamped);
    setZoom(Math.round(clamped * 100));
  }, []);

  const handleImageUpload = useCallback((file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      fabric.Image.fromURL(ev.target.result, (img) => {
        const canvas = fabricCanvas.current;
        const max = Math.min(canvas.width, canvas.height) * 0.5;
        if (img.width > max) img.scaleToWidth(max);
        img.set({ left: 60, top: 60 });
        canvas.add(img);
        canvas.setActiveObject(img);
        canvas.renderAll();
        const saveState = () => { history.current.push(canvas.toJSON()); redoStack.current = []; forceUpdate(n => n + 1); };
        saveState();
        showToast('Image added!');
      });
    };
    reader.readAsDataURL(file);
  }, [showToast]);

  const sizePercent = ((brushSize - 1) / 29) * 100;

  const tools = [
    { id: 'select', icon: <MousePointer2 size={15} />, title: 'Select (V)' },
    { id: 'pen', icon: <Pen size={15} />, title: 'Pen (P)' },
    { id: 'eraser', icon: <Eraser size={15} />, title: 'Eraser (E)' },
    { id: 'rectangle', icon: <Square size={15} />, title: 'Rectangle (R)', testId: 'tool-rectangle' },
    { id: 'circle', icon: <Circle size={15} />, title: 'Circle (C)' },
    { id: 'line', icon: <Minus size={15} />, title: 'Line (L)' },
    { id: 'arrow', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="5" y1="19" x2="19" y2="5"/><polyline points="9 5 19 5 19 15"/></svg>, title: 'Arrow (A)' },
    { id: 'text', icon: <Type size={15} />, title: 'Text – double-click (T)' },
  ];

  return (
    <div className="wb-app">
      {toast && <Toast key={toast.id} message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      {/* hidden file input for image upload */}
      <input ref={fileInputRef} type="file" accept="image/*" style={{ display: 'none' }}
        onChange={e => { handleImageUpload(e.target.files?.[0]); e.target.value = ''; }} />

      {/* ─── NAVBAR ─── */}
      <header className="wb-navbar">
        <div className="wb-logo">
          <div className="wb-logo-icon">W</div>
          <span className="wb-logo-text">WhiteBoard</span>
        </div>

        {/* Connection-aware Live badge */}
        <div className={`wb-live-badge${connected ? '' : ' wb-live-badge--off'}`}>
          {connected ? <><span className="wb-live-dot" /><span className="wb-live-label">Live</span></> : <><WifiOff size={12} style={{ color: '#ef4444' }} /><span className="wb-live-label" style={{ color: '#ef4444' }}>Off</span></>}
        </div>

        {/* Editable board name */}
        {editingName ? (
          <input
            className="wb-board-name-input"
            value={boardName}
            autoFocus
            onChange={e => setBoardName(e.target.value)}
            onBlur={() => setEditingName(false)}
            onKeyDown={e => { if (e.key === 'Enter') setEditingName(false); }}
          />
        ) : (
          <span className="wb-board-name" onClick={() => setEditingName(true)} title="Click to rename">
            {boardName}
          </span>
        )}

        <div className="wb-nav-divider" />

        {/* Tools */}
        <div className="wb-tools">
          {tools.map(t => (
            <button key={t.id}
              className={`wb-tool-btn${activeTool === t.id ? ' active' : ''}`}
              onClick={() => setActiveTool(t.id)}
              title={t.title} data-testid={t.testId}>
              {t.icon}
            </button>
          ))}
          {/* Image upload button */}
          <button className="wb-tool-btn" onClick={() => fileInputRef.current?.click()} title="Upload image (drag & drop also works)">
            <ImagePlus size={15} />
          </button>
        </div>

        <div className="wb-nav-divider" />

        {/* Color */}
        <div className="wb-control-group">
          <span className="wb-control-label">Color</span>
          <div className="wb-color-swatch" style={{ background: color }}>
            <input type="color" value={color} onChange={e => setColor(e.target.value)} />
          </div>
        </div>

        {/* Quick colors */}
        <div className="wb-quick-colors">
          {QUICK_COLORS.map(c => (
            <button key={c} className={`wb-qcolor${color === c ? ' active' : ''}`}
              style={{ background: c }} onClick={() => setColor(c)} title={c} />
          ))}
        </div>

        <div className="wb-nav-divider" />

        {/* Size */}
        <div className="wb-control-group">
          <span className="wb-control-label">Size {brushSize}</span>
          <input type="range" className="wb-range" min={1} max={30} value={brushSize}
            style={{ '--pct': `${sizePercent}%` }} onChange={e => setBrushSize(Number(e.target.value))} />
        </div>

        <div className="wb-nav-divider" />

        {/* Opacity */}
        <div className="wb-control-group">
          <span className="wb-control-label">Opac {opacity}%</span>
          <input type="range" className="wb-range" min={10} max={100} value={opacity}
            style={{ '--pct': `${opacity}%` }} onChange={e => setOpacity(Number(e.target.value))} />
        </div>

        {/* Actions */}
        <div className="wb-actions">
          <button className="wb-action-btn" onClick={handleUndo} data-testid="undo-button" title="Undo (Ctrl+Z)" disabled={history.current.length <= 1}><Undo2 size={15} /></button>
          <button className="wb-action-btn" onClick={handleRedo} data-testid="redo-button" title="Redo (Ctrl+Y)" disabled={redoStack.current.length === 0}><Redo2 size={15} /></button>
          <button className="wb-action-btn" onClick={handleClear} title="Clear canvas"><Trash2 size={15} /></button>
          <div className="wb-nav-divider" style={{ margin: '0 2px' }} />
          <button className="wb-action-btn" onClick={handleShare} title="Copy board URL"><Share2 size={15} /></button>
          <button className="wb-action-btn" onClick={handleExportPNG} title="Export as PNG"><Download size={15} /></button>
          <button className="wb-action-btn save" onClick={() => handleSave(false)} disabled={saving} title="Save (Ctrl+S)">
            <Save size={14} /> {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </header>

      {/* ─── BODY ─── */}
      <div className="wb-body">

        {/* ─── SIDEBAR ─── */}
        <aside className="wb-sidebar">
          {/* Back to Dashboard */}
          <div className="wb-sidebar-section">
            <button className="wb-back-btn" onClick={() => navigate('/board/dashboard')} title="Back to Dashboard">
              <LayoutDashboard size={13} /> Dashboard
            </button>
          </div>

          <hr className="wb-sidebar-hr" />

          {/* Online users */}
          <div className="wb-sidebar-section">
            <div className="wb-sidebar-title">
              Online <span className="wb-online-count">{users.length}</span>
            </div>
            <div data-testid="user-list">
              {users.map((u, i) => (
                <div key={u.id} className="wb-user-item">
                  <div className="wb-user-avatar" style={{ background: AVATAR_COLORS[i % AVATAR_COLORS.length] }}>
                    {(u.name || 'U').charAt(0).toUpperCase()}
                  </div>
                  <span className="wb-user-name">{u.name || 'User'}</span>
                  {u.id === socket.id && <span className="wb-you-badge">you</span>}
                </div>
              ))}
            </div>
          </div>

          <hr className="wb-sidebar-hr" />

          {/* Grid toggle */}
          <div className="wb-sidebar-section">
            <div className="wb-sidebar-title">Canvas</div>
            <button className={`wb-toggle-btn${showGrid ? ' active' : ''}`} onClick={() => setShowGrid(g => !g)}>
              {showGrid ? '✦ Grid On' : '○ Grid Off'}
            </button>
          </div>

          <hr className="wb-sidebar-hr" />

          {/* Zoom */}
          <div className="wb-sidebar-section">
            <div className="wb-sidebar-title">Zoom</div>
            <div className="wb-zoom-controls">
              <button className="wb-zoom-btn" onClick={() => applyZoom(zoom - 10)}><ZoomOut size={13} /></button>
              <span className="wb-zoom-label">{zoom}%</span>
              <button className="wb-zoom-btn" onClick={() => applyZoom(zoom + 10)}><ZoomIn size={13} /></button>
              <button className="wb-zoom-btn wb-zoom-reset" onClick={() => applyZoom(100)}>Reset</button>
            </div>
          </div>

          <hr className="wb-sidebar-hr" />

          {/* Shortcuts */}
          <div className="wb-sidebar-section">
            <div className="wb-sidebar-title">Shortcuts</div>
            {[['V','Select'],['P','Pen'],['E','Eraser'],['R','Rect'],['C','Circle'],['L','Line'],['A','Arrow'],['T','Text'],['Del','Delete'],['Ctrl+Z','Undo'],['Ctrl+Y','Redo'],['Ctrl+S','Save']].map(([k, d]) => (
              <div key={k} className="wb-shortcut-item">
                <span className="wb-shortcut-key">{k}</span>
                <span className="wb-shortcut-sep"> — </span>
                <span className="wb-shortcut-desc">{d}</span>
              </div>
            ))}
          </div>
        </aside>

        {/* ─── CANVAS ─── */}
        <main className="wb-canvas-area">
          <div ref={wrapperRef} className={`wb-canvas-wrapper${showGrid ? ' wb-grid' : ''}`} style={{ width: '100%', height: '100%' }}>
            <canvas ref={canvasRef} />

            {/* Remote cursors */}
            {Object.entries(cursors).map(([id, cursor]) =>
              id !== socket.id ? (
                <div key={id} className="remote-cursor" data-testid="remote-cursor"
                  style={{ transform: `translate(${cursor.x}px, ${cursor.y}px)` }}>
                  <MousePointer2 color="#f59e0b" fill="#f59e0b" size={16} />
                  <div className="cursor-name">{cursor.name}</div>
                </div>
              ) : null
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
