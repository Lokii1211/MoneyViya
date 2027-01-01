export async function photoJPEG(file){
  if(!file.size || file.size>16000000)throw Error('Image size')
  const url=URL.createObjectURL(file)
  try{
    const image=new Image()
    image.src=url
    await image.decode()
    const scale=Math.min(1,2000/Math.max(image.naturalWidth,image.naturalHeight))
    const canvas=document.createElement('canvas')
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale))
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale))
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='white'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(image,0,0,canvas.width,canvas.height)
    const encoded=canvas.toDataURL('image/jpeg',.87).split(',')[1]
    if(!encoded||encoded.length>3950000)throw Error('Choose a smaller photo')
    return encoded
  }finally{URL.revokeObjectURL(url)}
}
