import './style.css';
export const metadata={title:'Torsdags Padel',description:'Klubbens padeloversigt',manifest:'/manifest.webmanifest',appleWebApp:{capable:true,statusBarStyle:'default',title:'Padel'},icons:{apple:'/padel-180.png',icon:'/padel-192.png'}};
export const viewport={themeColor:'#202a1e',width:'device-width',initialScale:1};
export default function Layout({children}){return <html lang="da"><body>{children}</body></html>}
