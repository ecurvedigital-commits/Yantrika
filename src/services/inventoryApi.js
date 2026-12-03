import { initialInventory } from "../data/inventory.js";

const STORAGE_KEY = "yantrika-inventory-v1";

function waitForDemoRequest() {
  return new Promise((resolve) => window.setTimeout(resolve, 220));
}

function validateInventory(value) {
  if (
    !value ||
    !Array.isArray(value.materials) ||
    !Array.isArray(value.yantras) ||
    !Array.isArray(value.orders)
  ) {
    throw new Error("Saved inventory has an invalid format.");
  }

  return value;
}

export async function fetchInventory() {
  await waitForDemoRequest();

  let savedData;
  try {
    savedData = window.localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    throw new Error("Could not read inventory from this browser.", {
      cause: error,
    });
  }

  if (!savedData) {
    return {
      inventory: JSON.parse(JSON.stringify(initialInventory)),
      updatedAt: null,
    };
  }

  try {
    const parsedData = JSON.parse(savedData);
    const storedInventory = parsedData.inventory ?? parsedData;
    return {
      inventory: validateInventory(storedInventory),
      updatedAt: parsedData.updatedAt ?? null,
    };
  } catch (error) {
    throw new Error(
      "Saved inventory could not be loaded. Check this browser's stored data and retry.",
      { cause: error },
    );
  }
}

export async function saveInventory(inventory) {
  await waitForDemoRequest();

  const updatedAt = new Date().toISOString();
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ inventory, updatedAt }),
    );
  } catch (error) {
    throw new Error("Inventory changes could not be saved in this browser.", {
      cause: error,
    });
  }

  return { updatedAt };
}
