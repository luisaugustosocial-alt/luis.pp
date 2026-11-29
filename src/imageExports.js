import html2canvas from "html2canvas";

export async function downloadElementAsImage(element, filename="documento.png", options={}) {
  if (!element) return;
  const originalWidth=element.style.width;
  const originalMinWidth=element.style.minWidth;
  const originalOverflow=element.style.overflow;
  const gridWrap=element.querySelector(".timetable-grid-wrap");
  const grid=element.querySelector(".timetable-grid");
  const wrapOverflow=gridWrap?.style.overflow;
  const gridWidth=grid?.style.width;
  const gridMinWidth=grid?.style.minWidth;
  try {
    if(options.captureWidth&&gridWrap&&grid){
      element.style.width=options.captureWidth+"px";
      element.style.minWidth=options.captureWidth+"px";
      element.style.overflow="visible";
      gridWrap.style.overflow="visible";
      grid.style.width=options.captureWidth+"px";
      grid.style.minWidth=options.captureWidth+"px";
    }
    const canvas=await html2canvas(element,{backgroundColor:"#ffffff",scale:2,useCORS:true,logging:false,windowWidth:options.captureWidth||window.innerWidth,ignoreElements:node=>node?.hasAttribute?.("data-html2canvas-ignore")});
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
    if(!blob)throw new Error("Não foi possível criar a imagem.");
    const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download=filename.endsWith(".png")?filename:filename+".png";document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1500);
  } finally {
    element.style.width=originalWidth;element.style.minWidth=originalMinWidth;element.style.overflow=originalOverflow;
    if(gridWrap)gridWrap.style.overflow=wrapOverflow;
    if(grid){grid.style.width=gridWidth;grid.style.minWidth=gridMinWidth;}
  }
}
