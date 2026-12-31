export function readFile(file: File, photo = false): Promise<string> {
  const limit = photo ? 2 : 20
  if (file.size > limit * 1024 * 1024 || !file.size)
    return Promise.reject(new Error('Выберите непустой файл до ' + limit + ' МБ'))
  if (
    ![
      'image/png',
      'image/jpeg',
      ...(photo
        ? []
        : [
            'application/pdf',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          ]),
    ].includes(file.type)
  )
    return Promise.reject(new Error('Неподдерживаемый тип файла'))
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'))
    reader.readAsDataURL(file)
  })
}
