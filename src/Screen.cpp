// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : Screen.cpp
//  Description : Screen
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

#include "Screen.h"
#include "Preferences.h"
#include "GameEngine.h"

/************************************************************************/
/* Constructor                                                          */
/************************************************************************/
Screen::Screen():
_time_elapsed(0.0f)
{
	_time_last_frame = CL_System::get_time();
	_framerate = 0;
	_next_second = _time_last_frame + 1000;
	_frame_counter = 0;
}

/************************************************************************/
/* Create or change current window                                      */
/************************************************************************/
void Screen::manage_window(GameEngine & game_engine)
{
	// Save the old main_window (if valid), so graphics are not lost when screen mode is changed.
	// It is destroyed as "previous_window" does out of scope
	CL_DisplayWindow previous_window = _main_window;

	_width = 800;
	_height = 600;

	CL_DisplayWindowDescription desc;
	desc.set_title("Project Nitro");
	desc.set_size(CL_Size(_width,_height), true);
	if(g_preferences.fullscreen)
	{
		desc.set_fullscreen(true);
		desc.set_decorations(false);
	}
	else
	{
		desc.set_allow_resize(true);
	}
	_main_window = CL_DisplayWindow(desc);
	if(g_preferences.fullscreen)
	{
		_main_window.hide_cursor();
	}
	else
	{
		_main_window.show_cursor();
	}

	_quit_event = _main_window.sig_window_close().connect(&game_engine, &GameEngine::stop);

	CL_PixelBuffer icon = CL_PixelBuffer("resources/icon.png");
	_main_window.set_large_icon(icon);

	display();
}

/************************************************************************/
/* Display (flip buffers)                                               */
/************************************************************************/
void Screen::display()
{
	// TIME ELAPSED
	unsigned int now = CL_System::get_time();
	unsigned int frame_time = now - _time_last_frame;
	_time_elapsed = (float) frame_time / 1000.0f;
	_time_last_frame = now;

	// FRAMERATE
	_frame_counter++;
	if(now > _next_second)
	{
		_framerate = _frame_counter;
		_frame_counter = 0;
		_next_second = now + 1000;
	}

	// FRAMERATE LIMITER
	int normal_time = 1000 / g_preferences.max_framerate;
	int d_time = normal_time - frame_time - frame_time;
	if(d_time > frame_time * 0.05)
	{
		CL_KeepAlive::process(d_time); 
	}
	else
	{
		CL_KeepAlive::process(); 
	}

	// DISPLAY !
	_main_window.flip(); 
}
