import { useCallback, useEffect, useRef, useState } from "react";
import { InventoryContext } from "./inventoryContext";
import { fetchInventory, saveInventory } from "../services/inventoryApi";

export function InventoryProvider({ children }) {
  const [inventory, setInventoryState] = useState(null);
  const [syncStatus, setSyncStatus] = useState("loading");
  const [syncError, setSyncError] = useState("");
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const inventoryRef = useRef(null);
  const saveQueue = useRef(Promise.resolve());
  const saveRevision = useRef(0);

  const refreshInventory = useCallback(async () => {
    setSyncStatus("loading");
    setSyncError("");
    try {
      const result = await fetchInventory();
      inventoryRef.current = result.inventory;
      setInventoryState(result.inventory);
      setLastSyncedAt(result.updatedAt);
      setSyncStatus("saved");
      return true;
    } catch (error) {
      console.error("Inventory load failed.", error);
      setSyncError(error.message);
      setSyncStatus("error");
      return false;
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchInventory()
      .then((result) => {
        if (!active) return;
        inventoryRef.current = result.inventory;
        setInventoryState(result.inventory);
        setLastSyncedAt(result.updatedAt);
        setSyncStatus("saved");
      })
      .catch((error) => {
        if (!active) return;
        console.error("Inventory load failed.", error);
        setSyncError(error.message);
        setSyncStatus("error");
      });

    return () => {
      active = false;
    };
  }, []);

  const setInventory = useCallback((update) => {
    if (!inventoryRef.current) {
      setSyncError("Inventory is still loading. Please retry your change.");
      setSyncStatus("error");
      return;
    }

    const nextInventory =
      typeof update === "function" ? update(inventoryRef.current) : update;
    inventoryRef.current = nextInventory;
    setInventoryState(nextInventory);
    setSyncStatus("saving");
    setSyncError("");

    const revision = ++saveRevision.current;
    const saveRequest = saveQueue.current.then(() =>
      saveInventory(nextInventory),
    );
    saveQueue.current = saveRequest.catch(() => {});

    saveRequest
      .then(({ updatedAt }) => {
        if (revision !== saveRevision.current) return;
        setLastSyncedAt(updatedAt);
        setSyncStatus("saved");
      })
      .catch((error) => {
        console.error("Inventory save failed.", error);
        if (revision !== saveRevision.current) return;
        setSyncError(error.message);
        setSyncStatus("error");
      });
  }, []);

  const retrySync = useCallback(() => {
    if (!inventoryRef.current) return refreshInventory();

    setSyncStatus("saving");
    setSyncError("");
    const revision = ++saveRevision.current;
    const saveRequest = saveQueue.current.then(() =>
      saveInventory(inventoryRef.current),
    );
    saveQueue.current = saveRequest.catch(() => {});

    return saveRequest
      .then(({ updatedAt }) => {
        if (revision === saveRevision.current) {
          setLastSyncedAt(updatedAt);
          setSyncStatus("saved");
        }
        return true;
      })
      .catch((error) => {
        console.error("Inventory retry failed.", error);
        if (revision === saveRevision.current) {
          setSyncError(error.message);
          setSyncStatus("error");
        }
        return false;
      });
  }, [refreshInventory]);

  return (
    <InventoryContext.Provider
      value={{
        inventory,
        setInventory,
        syncStatus,
        syncError,
        lastSyncedAt,
        refreshInventory,
        retrySync,
      }}
    >
      {children}
    </InventoryContext.Provider>
  );
}
