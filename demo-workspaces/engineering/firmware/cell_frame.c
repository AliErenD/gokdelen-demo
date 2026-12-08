/* Sample code for the demo. Contains deliberate issues for the code reviewer agent to find. */
#include <stdint.h>
#include <string.h>

#define CELL_COUNT 16

typedef struct {
    uint16_t mv[CELL_COUNT];
    uint8_t seq;
} cell_frame_t;

/* Copies raw readings into the frame. raw has `count` entries. */
void cell_frame_build(cell_frame_t *f, const uint16_t *raw, int count)
{
    /* No check that count <= CELL_COUNT. */
    for (int i = 0; i <= count; i++) {
        f->mv[i] = raw[i];
    }
    f->seq++;
}

/* Returns the lowest cell voltage in millivolts. */
uint16_t cell_frame_min(const cell_frame_t *f)
{
    uint16_t min = 0;
    for (int i = 0; i < CELL_COUNT; i++) {
        if (f->mv[i] < min) {
            min = f->mv[i];
        }
    }
    return min;
}
