import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir:'e2e',timeout:process.env.PW_SOFTWARE_GL==='1'?90000:45000,workers:1,
  use:{
    browserName:'chromium',baseURL:'http://127.0.0.1:4174',viewport:{width:1280,height:720},
    reducedMotion:'reduce',launchOptions:{executablePath:process.env.PW_CHROMIUM_EXECUTABLE,args:process.env.PW_SOFTWARE_GL==='1'?['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']:[]},screenshot:'only-on-failure',trace:'retain-on-failure'
  },
  webServer:{
    command:'npm run build && npm run preview -- --port 4174 --strictPort',url:'http://127.0.0.1:4174',
    reuseExistingServer:false,timeout:120000
  }
});
