import { Component } from 'react'
import { createRoot } from 'react-dom/client'
import { BarChart3 } from 'lucide-react'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import 'react-grid-layout/css/styles.css'
import 'react-resizable/css/styles.css'
import './styles.css'
import App from './App.jsx'

class RootBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  render() {
    if (this.state.error) {
      return (
        <div className="empty-report">
          <BarChart3 size={28} />
          <strong>The report could not be drawn.</strong>
          <span>Reload the page or reset the sample report.</span>
        </div>
      )
    }
    return this.props.children
  }
}

createRoot(document.getElementById('root')).render(
  <RootBoundary>
    <App />
  </RootBoundary>,
)
