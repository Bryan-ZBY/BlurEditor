import { ref } from 'vue'

const TABS_STORAGE_KEY = 'editor_tabs_v1'

function loadFromStorage() {
  try {
    const data = localStorage.getItem(TABS_STORAGE_KEY)
    if (data) {
      return JSON.parse(data)
    }
  } catch (e) {
    console.error('Failed to load tabs:', e)
  }
  return null
}

function saveToStorage(tabs, activeTabId) {
  try {
    localStorage.setItem(TABS_STORAGE_KEY, JSON.stringify({ tabs, activeTabId }))
  } catch (e) {
    console.error('Failed to save tabs:', e)
  }
}

export function useTabs() {
  const saved = loadFromStorage()
  const tabs = ref(saved?.tabs || [])
  const activeTabId = ref(saved?.activeTabId || null)

  function persist() {
    const workspace = tabs.value.filter(t => !t.isDisk)
    const selected = workspace.find(t => t.fileId === activeTabId.value)
    saveToStorage(workspace, selected?.fileId || null)
  }

  function openTab(file) {
    const existing = tabs.value.find(t => t.fileId === file.id)
    if (existing) existing.fileName = file.name
    else tabs.value.push({
      fileId: file.id, fileName: file.name, isPinned: false, isDisk: Boolean(file.isDisk)
    })
    activeTabId.value = file.id
    persist()
  }

  function closeTab(fileId) {
    const index = tabs.value.findIndex(t => t.fileId === fileId)
    if (index === -1) return

    const wasActive = activeTabId.value === fileId
    tabs.value.splice(index, 1)

    if (wasActive) {
      if (tabs.value.length > 0) {
        const newIndex = Math.min(index, tabs.value.length - 1)
        activeTabId.value = tabs.value[newIndex].fileId
      } else {
        activeTabId.value = null
      }
    }
    persist()
  }

  function updateTabName(fileId, newName) {
    const tab = tabs.value.find(t => t.fileId === fileId)
    if (tab) {
      tab.fileName = newName
      persist()
    }
  }

  function moveTab(fromIndex, toIndex) {
    if (fromIndex < 0 || fromIndex >= tabs.value.length) return
    if (toIndex < 0 || toIndex >= tabs.value.length) return
    const [tab] = tabs.value.splice(fromIndex, 1)
    tabs.value.splice(toIndex, 0, tab)
    persist()
  }

  function togglePinTab(fileId) {
    const tab = tabs.value.find(t => t.fileId === fileId)
    if (tab) {
      tab.isPinned = !tab.isPinned
      persist()
    }
  }

  function validateTabs(validFileIds) {
    const validIds = new Set(validFileIds)
    const invalidTabs = tabs.value.filter(t => !t.isDisk && !validIds.has(t.fileId))
    invalidTabs.forEach(tab => closeTab(tab.fileId))
  }


  return {
    tabs,
    activeTabId,
    openTab,
    closeTab,
    updateTabName,
    moveTab,
    togglePinTab,
    validateTabs
  }
}
