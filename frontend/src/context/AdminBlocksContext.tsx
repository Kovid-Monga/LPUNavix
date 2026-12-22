import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { CreateRoadBlockPayload, LatLng, RoadBlock, UpdateRoadBlockPayload } from '@/types/campus';
import {
  adminLogin,
  adminLogout,
  checkAdminSession,
  createRoadBlock,
  deleteRoadBlock,
  fetchBlocks,
  updateRoadBlock,
} from '@/services/api';
import { useCampusApp } from '@/context/CampusAppContext';

export interface PendingBlockCandidate {
  name: string;
  type: 'segment' | 'way';
  refId: string;
  wayId?: string | number | null;
  coords: LatLng[];
  markerCoord: LatLng;
}

interface AdminBlocksContextValue {
  blocks: RoadBlock[];
  isAdmin: boolean;
  adminUsername: string | null;
  plottingMode: boolean;
  loginModalOpen: boolean;
  panelModalOpen: boolean;
  pendingCandidate: PendingBlockCandidate | null;
  editingBlock: RoadBlock | null;
  openAdminPortal: () => void;
  closeLoginModal: () => void;
  closePanelModal: () => void;
  closeBlockConfirmModal: () => void;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  togglePlottingMode: () => void;
  beginBlockFromMapClick: (candidate: PendingBlockCandidate) => void;
  openManageBlock: (block: RoadBlock) => void;
  saveNewBlock: (payload: CreateRoadBlockPayload) => Promise<void>;
  saveBlockUpdate: (blockId: string, payload: UpdateRoadBlockPayload) => Promise<void>;
  removeBlock: (blockId: string) => Promise<void>;
  focusBlock: (blockId: string) => void;
  refreshBlocks: () => Promise<void>;
}

const AdminBlocksContext = createContext<AdminBlocksContextValue | null>(null);

export function AdminBlocksProvider({ children }: { children: React.ReactNode }) {
  const { mapEngineRef, recomputeRoute, showToast } = useCampusApp();
  const [blocks, setBlocks] = useState<RoadBlock[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminUsername, setAdminUsername] = useState<string | null>(null);
  const [plottingMode, setPlottingMode] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [panelModalOpen, setPanelModalOpen] = useState(false);
  const [pendingCandidate, setPendingCandidate] = useState<PendingBlockCandidate | null>(null);
  const [editingBlock, setEditingBlock] = useState<RoadBlock | null>(null);

  const recomputeRouteRef = useRef(recomputeRoute);
  recomputeRouteRef.current = recomputeRoute;
  const lastBlocksKeyRef = useRef<string>('');

  const refreshBlocks = useCallback(async () => {
    try {
      const list = await fetchBlocks();
      const key = JSON.stringify(list.map((b) => `${b.id}:${b.reason}:${b.expiresAt || ''}`));
      setBlocks(list);
      mapEngineRef.current?.updateHazardBlocks(list);
      if (lastBlocksKeyRef.current !== '' && key !== lastBlocksKeyRef.current) {
        recomputeRouteRef.current();
      }
      lastBlocksKeyRef.current = key;
    } catch {
      // ignore transient network errors
    }
  }, [mapEngineRef]);

  // Check admin session ONCE on mount (only sends request if token exists, matching js/admin_blocks.js)
  useEffect(() => {
    checkAdminSession().then((res) => {
      setIsAdmin(res.ok);
      setAdminUsername(res.username || null);
    });
  }, []);

  // Poll public /api/blocks every 15s (stable interval — never restarts on route changes)
  useEffect(() => {
    refreshBlocks();
    const timer = window.setInterval(refreshBlocks, 15000);
    return () => window.clearInterval(timer);
  }, [refreshBlocks]);

  const openAdminPortal = useCallback(() => {
    if (isAdmin) {
      setPanelModalOpen(true);
    } else {
      setLoginModalOpen(true);
    }
  }, [isAdmin]);

  const login = useCallback(
    async (username: string, password: string) => {
      const data = await adminLogin(username, password);
      setIsAdmin(true);
      setAdminUsername(data.username);
      setLoginModalOpen(false);
      setPanelModalOpen(true);
      showToast(`Signed in as ${data.username}`);
    },
    [showToast],
  );

  const logout = useCallback(async () => {
    await adminLogout();
    setIsAdmin(false);
    setAdminUsername(null);
    setPlottingMode(false);
    setPanelModalOpen(false);
    showToast('Signed out of Admin Portal.');
  }, [showToast]);

  const togglePlottingMode = useCallback(() => {
    setPlottingMode((prev) => {
      const next = !prev;
      if (next) {
        setPanelModalOpen(false);
        showToast('Plotting mode active: click any road or footpath to block it.');
      } else {
        showToast('Plotting mode disabled.');
      }
      return next;
    });
  }, [showToast]);

  const beginBlockFromMapClick = useCallback((candidate: PendingBlockCandidate) => {
    setEditingBlock(null);
    setPendingCandidate(candidate);
  }, []);

  const openManageBlock = useCallback((block: RoadBlock) => {
    setPendingCandidate(null);
    setEditingBlock(block);
  }, []);

  const saveNewBlock = useCallback(
    async (payload: CreateRoadBlockPayload) => {
      await createRoadBlock(payload);
      setPendingCandidate(null);
      await refreshBlocks();
      showToast('Road/footpath closure saved.');
    },
    [refreshBlocks, showToast],
  );

  const saveBlockUpdate = useCallback(
    async (blockId: string, payload: UpdateRoadBlockPayload) => {
      await updateRoadBlock(blockId, payload);
      setEditingBlock(null);
      await refreshBlocks();
      showToast('Closure updated.');
    },
    [refreshBlocks, showToast],
  );

  const removeBlock = useCallback(
    async (blockId: string) => {
      await deleteRoadBlock(blockId);
      setEditingBlock(null);
      await refreshBlocks();
      showToast('Path reopened.');
    },
    [refreshBlocks, showToast],
  );

  const focusBlock = useCallback(
    (blockId: string) => {
      const target = blocks.find((b) => b.id === blockId);
      if (!target) return;
      const coord = target.markerCoord || target.coords?.[0];
      if (coord) mapEngineRef.current?.flyTo(coord, 18.2);
    },
    [blocks, mapEngineRef],
  );

  return (
    <AdminBlocksContext.Provider
      value={{
        blocks,
        isAdmin,
        adminUsername,
        plottingMode,
        loginModalOpen,
        panelModalOpen,
        pendingCandidate,
        editingBlock,
        openAdminPortal,
        closeLoginModal: () => setLoginModalOpen(false),
        closePanelModal: () => setPanelModalOpen(false),
        closeBlockConfirmModal: () => {
          setPendingCandidate(null);
          setEditingBlock(null);
        },
        login,
        logout,
        togglePlottingMode,
        beginBlockFromMapClick,
        openManageBlock,
        saveNewBlock,
        saveBlockUpdate,
        removeBlock,
        focusBlock,
        refreshBlocks,
      }}
    >
      {children}
    </AdminBlocksContext.Provider>
  );
}

export function useAdminBlocks() {
  const ctx = useContext(AdminBlocksContext);
  if (!ctx) throw new Error('useAdminBlocks must be used inside AdminBlocksProvider');
  return ctx;
}
