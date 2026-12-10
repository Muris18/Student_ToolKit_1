import { Html, Head, Main, NextScript } from 'next/document';

export default function Document() {
  // Izpildās pirms pirmās atzīmēšanas: tēma, ierīces tips un splash statuss (bez mirgošanas)
  const init = `try{var d=document.documentElement,u=navigator.userAgent,w=innerWidth;var m=/Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(u)||(navigator.maxTouchPoints>1&&/Macintosh/.test(u));d.dataset.device=(m&&w<1100)||w<768?'mobile':'desktop';d.dataset.splash=sessionStorage.getItem('sp-splash')?'off':'on';if(localStorage.getItem('sp-session'))d.dataset.auth='1';var t=localStorage.getItem('sp-theme');if(t!=='night')t='paper';d.dataset.theme=t;if(t==='night')document.querySelector('meta[name="theme-color"]').setAttribute('content','#12151a')}catch(e){document.documentElement.dataset.theme='paper';document.documentElement.dataset.device='desktop'}`;
  return (
    <Html lang="lv" data-theme="paper" data-device="desktop" data-splash="on">
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="theme-color" content="#f3f6f8" />
        <meta name="description" content="Study Pilot — AI skolotājs un treniņi 9. un 12. klases valsts eksāmeniem. Mājieni, nevis gatavas atbildes." />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <script dangerouslySetInnerHTML={{ __html: init }} />
      </Head>
      <body><Main /><NextScript /></body>
    </Html>
  );
}
