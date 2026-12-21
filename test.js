// Test script to verify project structure
const fs = require('fs')
const path = require('path')

// Define the expected project structure
const expectedStructure = [
  'package.json',
  'README.md',
  '.gitignore',
  '.npmrc',
  '.eslintrc.json',
  '.prettierrc',
  'LICENSE',
  'test.js',
  'start.js',
  'src/main/main.js',
  'src/renderer/index.html',
  'src/renderer/renderer.js',
  'src/components/Dashboard.jsx',
  'src/api/DashboardAPI.js',
  'src/styles.css'
]

console.log('Testing project structure...')

let allFilesExist = true

// Check each expected file
expectedStructure.forEach(filePath => {
  const fullPath = path.join(__dirname, filePath)
  if (fs.existsSync(fullPath)) {
    console.log(`✅ ${filePath} exists`)
  } else {
    console.log(`❌ ${filePath} does not exist`)
    allFilesExist = false
  }
})

if (allFilesExist) {
  console.log('\n🎉 All project files are in place!')
  console.log('The AI Assistant Dashboard project is ready for development.')
} else {
  console.log('\n❌ Some files are missing. Please check the project structure.')
  process.exit(1)
}

// Verify package.json
try {
  const packageJson = require('./package.json')
  console.log('\n✅ package.json is valid')
  console.log(`Project: ${packageJson.name} v${packageJson.version}`)
} catch (error) {
  console.log('\n❌ package.json is invalid')
  console.error(error)
}

console.log('\n✅ Test completed successfully')