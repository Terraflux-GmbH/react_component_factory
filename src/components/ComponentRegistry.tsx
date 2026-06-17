import { createContext, useContext, useRef, useCallback, useEffect } from 'react';
import React from 'react';

type SnapshotFn = () => Record<string, unknown>;

interface RegistryContextValue {
  register: (id: string, fn: SnapshotFn) => void;
  unregister: (id: string) => void;
}

const RegistryContext = createContext<RegistryContextValue | null>(null);

interface ComponentRegistryProps {
  children: React.ReactNode;
  onSnapshot: (data: Record<string, unknown>) => void;
  triggerRef: React.RefObject<() => void>;
}

function ComponentRegistry({ children, onSnapshot, triggerRef }: ComponentRegistryProps) {
  const registry = useRef<Map<string, SnapshotFn>>(new Map());

  const register = useCallback((id: string, fn: SnapshotFn) => {
    registry.current.set(id, fn);
  }, []);

  const unregister = useCallback((id: string) => {
    registry.current.delete(id);
  }, []);

  // expose trigger to parent via ref
  triggerRef.current = () => {
    const snapshot: Record<string, unknown> = {};
    registry.current.forEach((fn, id) => {
      snapshot[id] = fn();
    });
    onSnapshot(snapshot);
  };

  return (
    <RegistryContext.Provider value={{ register, unregister }}>
      {children}
    </RegistryContext.Provider>
  );
}

export function useRegistry(id: string, snapshotFn: SnapshotFn) {
  const ctx = useContext(RegistryContext);
  if (!ctx) return;

  useEffect(() => {
    ctx.register(id, snapshotFn);
    return () => ctx.unregister(id);
  }, [id]);
}

export default ComponentRegistry;
