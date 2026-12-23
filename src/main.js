import { createApp } from 'vue'
import App from './App.vue'
import { toolbarTip, installTips } from './toolbarTip.js'
import '../style.css'
import './syntax.css'
import './workbench.css'
import './jade.css'
import './prose.css'

installTips()
createApp(App).directive('tip', toolbarTip).mount('#app')
