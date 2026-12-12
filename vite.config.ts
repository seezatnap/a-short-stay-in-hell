import { defineConfig } from 'vite'

// Keep the engine cacheable across changes to the library and its UI.
export default defineConfig({
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {name:'three-core',test:/three[.]core[.]js$/,priority:2},
            {name:'three-renderer',test:/three[.]module[.]js$/,priority:1}
          ]
        }
      }
    }
  }
})
