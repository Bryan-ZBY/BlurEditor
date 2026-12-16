<template>
  <Transition name="overlay">
    <div v-if="visible" class="confirm-overlay" @click.self="$emit('cancel')" @keydown.esc.stop="$emit('cancel')">
      <Transition name="modal-scale">
        <div v-if="visible" class="confirm-modal" :class="{ 'is-dark': isDark }">
          <div class="confirm-icon-wrapper">
            <div class="confirm-icon" :class="iconType">
              <svg v-if="iconType === 'warning'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
              </svg>
              <svg v-else-if="iconType === 'success'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/>
              </svg>
              <svg v-else xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
            </div>
          </div>
          <h3 class="confirm-title">{{ title }}</h3>
          <p class="confirm-desc">{{ message }}</p>
          <div class="confirm-actions">
            <button class="btn btn-secondary" @click="$emit('cancel')">{{ cancelText }}</button>
            <button
              class="btn"
              :class="confirmVariant === 'primary' ? 'btn-primary' : 'btn-danger'"
              @click="$emit('confirm')"
            >
              {{ confirmText }}
            </button>
          </div>
        </div>
      </Transition>
    </div>
  </Transition>
</template>

<script setup>
defineProps({
  visible: Boolean,
  isDark: { type: Boolean, default: false },
  title: { type: String, default: '确认操作' },
  message: { type: String, default: '确定要执行此操作吗？' },
  iconType: { type: String, default: 'warning' },
  confirmText: { type: String, default: '确认' },
  cancelText: { type: String, default: '取消' },
  confirmVariant: { type: String, default: 'danger' }
})

defineEmits(['confirm', 'cancel'])
</script>

<style scoped>
.confirm-overlay {
  position: fixed;
  inset: 0;
  background: var(--backdrop);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10000;
}

.overlay-enter-active,
.overlay-leave-active {
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

.overlay-enter-from,
.overlay-leave-to {
  opacity: 0;
}

.confirm-modal {
  width: 380px;
  max-width: calc(100vw - 2rem);
  background: var(--menu-bg);
  border-radius: 1rem;
  box-shadow: var(--dialog-shadow);
  overflow: hidden;
  border: 1px solid var(--border-color);
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.modal-scale-enter-active {
  transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.modal-scale-leave-active {
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

.modal-scale-enter-from,
.modal-scale-leave-to {
  opacity: 0;
  transform: scale(0.92);
}

.confirm-icon-wrapper {
  margin-bottom: 1rem;
}

.confirm-icon {
  width: 3.5rem;
  height: 3.5rem;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.5rem;
  transition: all 0.3s ease;
}

.confirm-icon svg {
  width: 1.75rem;
  height: 1.75rem;
}

.confirm-icon.warning {
  background: var(--warning-bg);
  color: var(--warning);
}

.confirm-icon.success {
  background: var(--success-bg);
  color: var(--success);
}

.confirm-icon.info {
  background: var(--brand-soft);
  color: var(--brand);
}

.confirm-title {
  margin: 0 0 0.5rem;
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--text-primary);
}

.confirm-desc {
  margin: 0 0 1.5rem;
  font-size: 0.875rem;
  color: var(--text-muted);
  line-height: 1.5;
}

.confirm-actions {
  display: flex;
  gap: 0.75rem;
  width: 100%;
}

.btn {
  flex: 1;
  padding: 0.625rem 1rem;
  border-radius: 0.5rem;
  font-size: 0.875rem;
  font-weight: 500;
  border: none;
  cursor: pointer;
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

.btn-secondary {
  background: var(--hover-bg);
  color: var(--text-primary);
}

.btn-secondary:hover {
  background: var(--border-color);
  transform: translateY(-1px);
}

.btn-danger {
  background: var(--danger-fill);
  color: var(--on-danger);
  box-shadow: var(--surface-shadow);
}

.btn-primary {
  background: var(--brand);
  color: var(--on-brand);
  box-shadow: var(--surface-shadow);
}

.btn-danger:hover {
  background: color-mix(in srgb, var(--danger-fill) 90%, var(--on-danger));
  transform: translateY(-1px);
  box-shadow: var(--surface-shadow);
}

.btn-primary:hover {
  background: var(--brand-hover);
  transform: translateY(-1px);
  box-shadow: var(--surface-shadow);
}
</style>
