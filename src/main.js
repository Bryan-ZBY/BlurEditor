import { createApp } from 'vue'
import App from './App.vue'
import { toolbarTip } from './toolbarTip.js'
import '../style.css'
import './syntax.css'
import './workbench.css'
import './jade.css'

createApp(App).directive('tip', toolbarTip).mount('#app')
