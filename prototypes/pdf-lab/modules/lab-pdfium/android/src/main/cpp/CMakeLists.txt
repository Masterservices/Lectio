cmake_minimum_required(VERSION 3.22)
project(lab_pdfium C)

# Downloaded and checked by get_pdfium.sh. Gradle adds this file to the application by itself.
set(PDFIUM ${CMAKE_SOURCE_DIR}/../../../pdfium)
add_library(pdfium SHARED IMPORTED)
set_target_properties(pdfium PROPERTIES
  IMPORTED_LOCATION ${PDFIUM}/${ANDROID_ABI}/libpdfium.so
  INTERFACE_INCLUDE_DIRECTORIES ${PDFIUM}/include)

add_library(labpdfium SHARED core.c jni.c)
target_compile_options(labpdfium PRIVATE -Wall -Werror -fvisibility=hidden)
target_link_libraries(labpdfium pdfium jnigraphics)

add_library(labmemory SHARED memory.c)
target_compile_options(labmemory PRIVATE -Wall -Werror)
target_link_libraries(labmemory dl)

# The isolated engine: the same core, with fonts for the documents that hold none and a limit for memory.
add_library(labsafe SHARED core.c fonts.c safe_jni.c ceiling.c)
target_compile_options(labsafe PRIVATE -Wall -Werror -fvisibility=hidden)
set_source_files_properties(ceiling.c PROPERTIES COMPILE_OPTIONS -fno-builtin)
target_link_libraries(labsafe pdfium android dl)
